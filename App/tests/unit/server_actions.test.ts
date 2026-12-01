import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Result, mockSupabase } from './supabase_mock';

// The server actions that change data: sign-in and sign-up, account details,
// resumes, postings and application statuses. The Supabase clients and the
// Next.js cache and redirect helpers are replaced, so nothing leaves the test.

const server = vi.hoisted(() => ({ createServerSupabase: vi.fn() }));
const admin = vi.hoisted(() => ({ updateUserById: vi.fn() }));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
const navigation = vi.hoisted(() => ({
    // The real redirect throws to stop the action; a marker error does the same here
    redirect: vi.fn((url: string) => {
        throw new Error(`redirect:${url}`);
    }),
}));

vi.mock('@/lib/supabase/server', () => server);
vi.mock('@/lib/supabase/admin', () => ({
    createAdminSupabase: () => ({ auth: { admin: { updateUserById: admin.updateUserById } } }),
}));
vi.mock('next/cache', () => cache);
vi.mock('next/navigation', () => navigation);

const { login } = await import('@/app/(auth)/signin/actions');
const { signup } = await import('@/app/(auth)/signup/actions');
const { updateAccount, updatePassword } = await import('@/app/(main)/account/actions');
const { createResume, updateResume } = await import('@/app/(main)/resumes/edit/actions');
const { updateApplicationStatus } = await import('@/app/(main)/applications/actions');
const { archiveJob, createJob, postJob, restoreJob, updateJob } =
    await import('@/app/(main)/jobs/edit/actions');

function withClient(options: Parameters<typeof mockSupabase>[0] = {}) {
    const supabase = mockSupabase(options);
    server.createServerSupabase.mockResolvedValue(supabase.client);
    return supabase;
}

beforeEach(() => {
    vi.clearAllMocks();
    admin.updateUserById.mockResolvedValue({ data: {}, error: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('login', () => {
    it('signs in, refreshes the layout and goes home', async () => {
        const { raw } = withClient();
        const credentials = { email: 'ada@example.test', password: 'secret1' };

        await expect(login(credentials)).rejects.toThrow('redirect:/');
        expect(raw.auth.signInWithPassword).toHaveBeenCalledWith(credentials);
        expect(cache.revalidatePath).toHaveBeenCalledWith('/', 'layout');
    });

    it('throws the sign-in error and stays on the page', async () => {
        withClient({ auth: { signIn: { error: { message: 'Invalid login credentials' } } } });

        await expect(login({ email: 'a@b.test', password: 'wrong1' })).rejects.toMatchObject({
            message: 'Invalid login credentials',
        });
        expect(navigation.redirect).not.toHaveBeenCalled();
    });
});

describe('signup', () => {
    const form = {
        first_name: 'Ada',
        last_name: 'Lovelace',
        account_type: 'Worker',
        email: 'ada@example.test',
        phone: '514-555-0100',
        postal_code: 'H3G 1M8',
        password: 'secret1',
    };

    it('creates the account with the profile fields as user data, then goes home', async () => {
        const { raw } = withClient();

        await expect(signup(form)).rejects.toThrow('redirect:/');
        expect(raw.auth.signUp).toHaveBeenCalledWith({
            email: 'ada@example.test',
            password: 'secret1',
            options: {
                data: {
                    first_name: 'Ada',
                    last_name: 'Lovelace',
                    account_type: 'Worker',
                    phone: '514-555-0100',
                    postal_code: 'H3G 1M8',
                },
            },
        });
    });

    it('never stores the password in the user data', async () => {
        const { raw } = withClient();

        await signup(form).catch(() => {});

        const [{ options }] = raw.auth.signUp.mock.calls[0] as unknown as [
            { options: { data: Record<string, unknown> } },
        ];
        expect(options.data).not.toHaveProperty('password');
    });

    it('throws the sign-up error', async () => {
        withClient({ auth: { signUp: { error: { message: 'User already registered' } } } });

        await expect(signup(form)).rejects.toMatchObject({ message: 'User already registered' });
        expect(navigation.redirect).not.toHaveBeenCalled();
    });
});

describe('updateAccount', () => {
    const details = {
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.test',
        phone: '514-555-0100',
        postal_code: 'H3G 1M8',
        city: 'Montreal',
        field: 'Software engineering',
        bio: 'Student developer.',
    };
    const profile = { ...details, account_type: 'Worker', avatar_url: null };

    it('saves the profile and leaves the sign-in email alone when it did not change', async () => {
        const { callsOn } = withClient({
            userId: 'u-1',
            userEmail: 'ada@example.test',
            tables: { profiles: { data: profile } },
        });

        expect(await updateAccount(details)).toEqual(profile);
        expect(admin.updateUserById).not.toHaveBeenCalled();
        const [update, eq] = callsOn('profiles');
        expect(update).toEqual(['update', { ...details, updated_at: expect.any(Date) }]);
        expect(eq).toEqual(['eq', 'id', 'u-1']);
    });

    it('changes the sign-in email too when it changed', async () => {
        withClient({
            userId: 'u-1',
            userEmail: 'old@example.test',
            tables: { profiles: { data: profile } },
        });

        await updateAccount(details);

        expect(admin.updateUserById).toHaveBeenCalledWith('u-1', {
            email: 'ada@example.test',
            email_confirm: true,
        });
    });

    it('stops when the new email is refused', async () => {
        const { raw } = withClient({ userEmail: 'old@example.test' });
        admin.updateUserById.mockResolvedValue({ error: { message: 'Email already in use' } });

        await expect(updateAccount(details)).rejects.toThrow('Email already in use');
        expect(raw.from).not.toHaveBeenCalled();
    });

    it('requires a signed-in user', async () => {
        withClient({ userId: null });

        await expect(updateAccount(details)).rejects.toThrow('You must be logged in.');
    });

    it('checks the details before saving anything', async () => {
        withClient();

        await expect(updateAccount({ ...details, phone: '5145550100' })).rejects.toThrow();
        expect(server.createServerSupabase).not.toHaveBeenCalled();
    });

    it('reports a failed save', async () => {
        withClient({ tables: { profiles: { data: null, error: { message: 'denied' } } } });

        await expect(updateAccount(details)).rejects.toThrow('denied');
    });

    it('reports a save that returned no profile', async () => {
        withClient({ tables: { profiles: { data: null } } });

        await expect(updateAccount(details)).rejects.toThrow('Failed to update the profile.');
    });
});

describe('updatePassword', () => {
    it('sets the new password', async () => {
        const { raw } = withClient();

        await updatePassword({ password: 'secret1', confirm_password: 'secret1' });

        expect(raw.auth.updateUser).toHaveBeenCalledWith({ password: 'secret1' });
    });

    it('refuses passwords that do not match without asking the server', async () => {
        withClient();

        await expect(
            updatePassword({ password: 'secret1', confirm_password: 'secret2' }),
        ).rejects.toThrow();
        expect(server.createServerSupabase).not.toHaveBeenCalled();
    });

    it('reports a refused password', async () => {
        withClient({ auth: { updateUser: { error: { message: 'Password is too weak' } } } });

        await expect(
            updatePassword({ password: 'secret1', confirm_password: 'secret1' }),
        ).rejects.toThrow('Password is too weak');
    });
});

const resume = {
    title: 'Main',
    summary: '',
    status: 'Draft',
    education: [],
    experience: [],
    skills: [],
    projects: [],
};

describe('resume editor actions', () => {
    it('createResume saves the resume for the signed-in Worker and goes to the list', async () => {
        const { callsOn } = withClient({ userId: 'w-1', tables: { resumes: { status: 201 } } });

        await expect(createResume(resume)).rejects.toThrow('redirect:/resumes');
        expect(callsOn('resumes')[0]).toEqual(['insert', { ...resume, user_id: 'w-1' }]);
        expect(cache.revalidatePath).toHaveBeenCalledWith('/resumes', 'layout');
    });

    it('createResume throws a database error and stays on the editor', async () => {
        const error = { message: 'insert denied' };
        withClient({ tables: { resumes: { error } } });

        await expect(createResume(resume)).rejects.toBe(error);
        expect(navigation.redirect).not.toHaveBeenCalled();
    });

    it('updateResume saves the changes with a new update time', async () => {
        const { callsOn } = withClient({ tables: { resumes: { data: [{ id: 'r-1' }] } } });

        await expect(updateResume('r-1', resume)).rejects.toThrow('redirect:/resumes');
        const [update, eq] = callsOn('resumes');
        expect(update).toEqual(['update', { ...resume, updated_at: expect.any(Date) }]);
        expect(eq).toEqual(['eq', 'id', 'r-1']);
    });

    it("updateResume reports another user's resume as not found instead of saving nothing", async () => {
        // Row security skips the row without an error, so nothing comes back.
        withClient({ tables: { resumes: { data: [] } } });

        await expect(updateResume('r-other', resume)).rejects.toThrow('Resume not found.');
        expect(navigation.redirect).not.toHaveBeenCalled();
    });

    it('createResume and updateResume check the fields on the server', async () => {
        const { callsOn } = withClient();

        await expect(createResume({ ...resume, title: '' })).rejects.toThrow();
        await expect(updateResume('r-1', { ...resume, title: '' })).rejects.toThrow();
        // Nothing reaches the database.
        expect(callsOn('resumes')).toEqual([]);
    });

    it('updateResume throws a database error', async () => {
        withClient({ tables: { resumes: { error: { message: 'denied' } } } });

        await expect(updateResume('r-1', resume)).rejects.toMatchObject({ message: 'denied' });
    });
});

describe('updateApplicationStatus', () => {
    it('sets the status and refreshes the applications page', async () => {
        const { callsOn } = withClient({ tables: { applications: { data: [{ id: 'a-1' }] } } });

        await updateApplicationStatus('a-1', 'Interview');

        expect(callsOn('applications')).toEqual([
            ['update', { status: 'Interview' }],
            ['eq', 'id', 'a-1'],
            ['select', 'id'],
        ]);
        expect(cache.revalidatePath).toHaveBeenCalledWith('/applications');
    });

    it('refuses a status outside the agreed list without changing anything', async () => {
        const { callsOn } = withClient();

        await expect(updateApplicationStatus('a-1', 'Hired')).rejects.toThrow();
        expect(callsOn('applications')).toEqual([]);
    });

    it('reports an application the Recruiter may not change', async () => {
        // Row security leaves the row out, so the update matches nothing
        withClient({ tables: { applications: { data: [] } } });

        await expect(updateApplicationStatus('a-1', 'Offered')).rejects.toThrow(
            'Application not found.',
        );
        expect(cache.revalidatePath).not.toHaveBeenCalled();
    });

    it('throws a database error', async () => {
        const error = { message: 'timeout' };
        withClient({ tables: { applications: { error } } });

        await expect(updateApplicationStatus('a-1', 'Offered')).rejects.toBe(error);
    });
});

describe('posting editor actions', () => {
    const job = {
        title: 'Dev',
        company: 'Acme',
        location: 'Montreal',
        category: 'Software',
        job_type: 'Full-time',
        status: 'Draft',
        salary_min: null,
        salary_max: null,
        description: '',
        application_deadline: null,
    };

    function jobsResult(result: Result) {
        return withClient({ userId: 'rec-1', tables: { jobs: result } });
    }

    it('createJob saves the checked posting for the signed-in Recruiter', async () => {
        const { callsOn } = jobsResult({ status: 201 });

        await expect(createJob({ ...job, title: '  Dev  ' })).rejects.toThrow('redirect:/jobs');
        expect(callsOn('jobs')[0]).toEqual(['insert', { ...job, recruiter_id: 'rec-1' }]);
        expect(cache.revalidatePath).toHaveBeenCalledWith('/jobs', 'layout');
    });

    it('createJob refuses an invalid posting without saving it', async () => {
        const { callsOn } = jobsResult({});

        await expect(createJob({ ...job, title: '' })).rejects.toThrow();
        expect(callsOn('jobs')).toEqual([]);
    });

    it('createJob throws a database error', async () => {
        jobsResult({ error: { message: 'denied' } });

        await expect(createJob(job)).rejects.toMatchObject({ message: 'denied' });
    });

    it("updateJob reports another recruiter's posting as not found", async () => {
        jobsResult({ data: [] });

        await expect(updateJob('j-other', job)).rejects.toThrow('Job posting not found.');
        expect(navigation.redirect).not.toHaveBeenCalled();
    });

    it("postJob reports another recruiter's posting as not found", async () => {
        jobsResult({ data: [] });

        await expect(postJob('j-other')).rejects.toThrow('Job posting not found.');
    });

    it('updateJob saves the checked changes to that posting', async () => {
        const { callsOn } = jobsResult({ data: [{ id: 'j-1' }] });

        await expect(updateJob('j-1', job)).rejects.toThrow('redirect:/jobs');
        expect(callsOn('jobs').slice(0, 2)).toEqual([
            ['update', job],
            ['eq', 'id', 'j-1'],
        ]);
    });

    it('updateJob throws a database error', async () => {
        jobsResult({ error: { message: 'denied' } });

        await expect(updateJob('j-1', job)).rejects.toMatchObject({ message: 'denied' });
    });

    it('postJob opens a draft without leaving the page', async () => {
        const { callsOn } = jobsResult({ data: [{ id: 'j-1' }] });

        await postJob('j-1');

        expect(callsOn('jobs').slice(0, 2)).toEqual([
            ['update', { status: 'Open' }],
            ['eq', 'id', 'j-1'],
        ]);
        expect(navigation.redirect).not.toHaveBeenCalled();
        expect(cache.revalidatePath).toHaveBeenCalledWith('/jobs', 'layout');
    });

    it('postJob throws a database error', async () => {
        jobsResult({ error: { message: 'denied' } });

        await expect(postJob('j-1')).rejects.toMatchObject({ message: 'denied' });
    });

    it('archiveJob archives the posting and refreshes the jobs and home pages', async () => {
        const { callsOn } = jobsResult({ data: [{ id: 'j-1' }] });

        await archiveJob('j-1');

        expect(callsOn('jobs')[0]).toEqual(['update', { status: 'Archived' }]);
        expect(cache.revalidatePath).toHaveBeenCalledWith('/jobs', 'layout');
        expect(cache.revalidatePath).toHaveBeenCalledWith('/');
    });

    it('restoreJob brings a posting back as Closed', async () => {
        const { callsOn } = jobsResult({ data: [{ id: 'j-1' }] });

        await restoreJob('j-1');

        expect(callsOn('jobs')[0]).toEqual(['update', { status: 'Closed' }]);
    });

    it('archiving another Recruiter posting reports it as not found', async () => {
        jobsResult({ data: [] });

        await expect(archiveJob('j-1')).rejects.toThrow('Job posting not found.');
        expect(cache.revalidatePath).not.toHaveBeenCalled();
    });

    it('archiving throws a database error', async () => {
        jobsResult({ error: { message: 'denied' } });

        await expect(restoreJob('j-1')).rejects.toMatchObject({ message: 'denied' });
    });
});
