import { describe, expect, it } from 'vitest';

import {
    applyToJob,
    getApplicationResume,
    getJob,
    getJobFilterOptions,
    getJobs,
    getNotifications,
    getRecruiterApplication,
    getRecruiterApplications,
    getRecruiterJob,
    getRecruiterJobs,
    getUserApplications,
    getUserProfile,
    getUserResume,
    getUserResumes,
    hasUserApplied,
    markNotificationsRead,
} from '@/lib/supabase/apis';

import { mockSupabase } from './supabase_mock';

// The query wrappers in lib/supabase/apis.ts. Row security does the access
// checks in the database; these tests check that each wrapper asks for the
// right rows and shapes the answer. Saved jobs and candidates are in
// saved_jobs_candidates.test.ts.

/** An application row as returned with its applicant merged in. */
function withApplicant(row: object) {
    return row as { applicant: { first_name: string } | null };
}

/** The calls on a table, without the select list, which only names columns. */
function filtersOn(calls: unknown[][]) {
    return calls.filter(([method]) => method !== 'select');
}

describe('profiles and resumes', () => {
    it('getUserProfile reads the signed-in user profile', async () => {
        const profile = { first_name: 'Ada', account_type: 'Worker' };
        const { client, callsOn } = mockSupabase({
            userId: 'u-1',
            tables: { profiles: { data: profile } },
        });

        expect(await getUserProfile(client)).toEqual({ data: profile, error: null, status: 200 });
        expect(filtersOn(callsOn('profiles'))).toEqual([['eq', 'id', 'u-1'], ['single']]);
    });

    it('getUserResumes lists the user resumes, most recently updated first', async () => {
        const { client, callsOn } = mockSupabase({
            userId: 'u-1',
            tables: { resumes: { data: [{ id: 'r-1' }] } },
        });

        expect((await getUserResumes(client)).data).toEqual([{ id: 'r-1' }]);
        const calls = callsOn('resumes');
        expect(calls[0][1]).toContain('file_path');
        expect(filtersOn(calls)).toEqual([
            ['eq', 'user_id', 'u-1'],
            ['order', 'updated_at', { ascending: false }],
        ]);
    });

    it('getUserResume reads one resume by id', async () => {
        const { client, callsOn } = mockSupabase({
            tables: { resumes: { data: { title: 'CV' } } },
        });

        expect((await getUserResume(client, 'r-9')).data).toEqual({ title: 'CV' });
        expect(filtersOn(callsOn('resumes'))).toEqual([['eq', 'id', 'r-9'], ['single']]);
    });
});

describe('getJobs', () => {
    it('lists only open postings, newest first, with no filters', async () => {
        const { client, callsOn } = mockSupabase({ tables: { jobs: { data: [{ id: 'j' }] } } });

        expect((await getJobs(client)).data).toEqual([{ id: 'j' }]);
        expect(filtersOn(callsOn('jobs'))).toEqual([
            ['eq', 'status', 'Open'],
            ['order', 'created_at', { ascending: false }],
        ]);
    });

    it('searches the title, company and description for the keyword', async () => {
        const { client, callsOn } = mockSupabase();

        await getJobs(client, { keyword: '  react  ' });

        expect(callsOn('jobs')).toContainEqual([
            'or',
            'title.ilike.%react%,company.ilike.%react%,description.ilike.%react%',
        ]);
    });

    it('removes characters that would break the search filter', async () => {
        const { client, callsOn } = mockSupabase();

        await getJobs(client, { keyword: 'C++ (dev), 100%' });

        const or = callsOn('jobs').find(([method]) => method === 'or')!;
        expect(or[1]).not.toMatch(/[()]/);
        expect(or[1]).toContain('title.ilike.%C++  dev   100%');
        expect((or[1] as string).split(',')).toHaveLength(3);
    });

    it('ignores a keyword made only of special characters', async () => {
        const { client, callsOn } = mockSupabase();

        await getJobs(client, { keyword: ' ,(%) ' });

        expect(callsOn('jobs').some(([method]) => method === 'or')).toBe(false);
    });

    it('applies the location, category and type filters exactly', async () => {
        const { client, callsOn } = mockSupabase();

        await getJobs(client, {
            location: 'Montreal',
            category: 'Software',
            jobType: 'Internship',
        });

        const calls = callsOn('jobs');
        expect(calls).toContainEqual(['eq', 'location', 'Montreal']);
        expect(calls).toContainEqual(['eq', 'category', 'Software']);
        expect(calls).toContainEqual(['eq', 'job_type', 'Internship']);
    });

    it('passes on a database error', async () => {
        const error = { message: 'timeout' };
        const { client } = mockSupabase({ tables: { jobs: { error } } });

        expect(await getJobs(client)).toEqual({ data: null, error, status: 400 });
    });
});

describe('job postings', () => {
    it('getJobFilterOptions reads the locations and categories of open postings', async () => {
        const { client, callsOn } = mockSupabase();

        await getJobFilterOptions(client);

        expect(callsOn('jobs')).toEqual([
            ['select', 'location, category'],
            ['eq', 'status', 'Open'],
        ]);
    });

    it('getJob reads one posting with its owner', async () => {
        const { client, callsOn } = mockSupabase({ tables: { jobs: { data: { id: 'j-1' } } } });

        expect((await getJob(client, 'j-1')).data).toEqual({ id: 'j-1' });
        const calls = callsOn('jobs');
        expect(calls[0][1]).toContain('recruiter_id');
        expect(filtersOn(calls)).toEqual([['eq', 'id', 'j-1'], ['single']]);
    });

    it('getRecruiterJobs lists only the signed-in Recruiter postings, newest first', async () => {
        const { client, callsOn } = mockSupabase({ userId: 'rec-1' });

        await getRecruiterJobs(client);

        expect(filtersOn(callsOn('jobs'))).toEqual([
            ['eq', 'recruiter_id', 'rec-1'],
            ['order', 'created_at', { ascending: false }],
        ]);
    });

    it('getRecruiterJob only finds a posting the Recruiter owns', async () => {
        const { client, callsOn } = mockSupabase({ userId: 'rec-1' });

        await getRecruiterJob(client, 'j-1');

        expect(filtersOn(callsOn('jobs'))).toEqual([
            ['eq', 'id', 'j-1'],
            ['eq', 'recruiter_id', 'rec-1'],
            ['single'],
        ]);
    });
});

describe('applyToJob', () => {
    it('refuses to apply without a resume, before any request', async () => {
        const { client, raw } = mockSupabase();

        const result = await applyToJob(client, 'j-1', '');

        expect(result.status).toBe(400);
        expect(result.error?.message).toBe('Choose a resume to apply.');
        expect(raw.auth.getClaims).not.toHaveBeenCalled();
        expect(raw.from).not.toHaveBeenCalled();
    });

    it('requires a signed-in user', async () => {
        const { client, raw } = mockSupabase({ userId: null });

        const result = await applyToJob(client, 'j-1', 'r-1');

        expect(result.status).toBe(401);
        expect(result.error?.message).toBe('You must be logged in to apply.');
        expect(raw.from).not.toHaveBeenCalled();
    });

    it('records the application with the chosen resume', async () => {
        const row = { id: 'a-1', job_id: 'j-1', resume_id: 'r-1', status: 'Applied' };
        const { client, callsOn } = mockSupabase({
            userId: 'w-1',
            tables: { applications: { data: row, status: 201 } },
        });

        expect(await applyToJob(client, 'j-1', 'r-1')).toEqual({
            data: row,
            error: null,
            status: 201,
        });
        const calls = callsOn('applications');
        expect(calls[0]).toEqual(['insert', { job_id: 'j-1', user_id: 'w-1', resume_id: 'r-1' }]);
        expect(calls[1][1]).toContain('resume_id');
        expect(calls[2]).toEqual(['single']);
    });

    it('passes on the duplicate error for a second application', async () => {
        const error = { message: 'duplicate key value', code: '23505' };
        const { client } = mockSupabase({ tables: { applications: { error, status: 409 } } });

        expect((await applyToJob(client, 'j-1', 'r-1')).error).toEqual(error);
    });
});

describe('the Worker applications', () => {
    it('getUserApplications requires a signed-in user', async () => {
        const { client } = mockSupabase({ userId: null });

        const result = await getUserApplications(client);

        expect(result).toMatchObject({ data: null, status: 401 });
        expect(result.error?.message).toBe('You must be logged in.');
    });

    it('getUserApplications lists the Worker applications with their posting, newest first', async () => {
        const rows = [{ id: 'a-1', jobs: { title: 'Dev' } }];
        const { client, callsOn } = mockSupabase({
            userId: 'w-1',
            tables: { applications: { data: rows } },
        });

        expect((await getUserApplications(client)).data).toEqual(rows);
        const calls = callsOn('applications');
        expect(calls[0][1]).toMatch(/jobs \(/);
        expect(filtersOn(calls)).toEqual([
            ['eq', 'user_id', 'w-1'],
            ['order', 'applied_at', { ascending: false }],
        ]);
    });

    it('hasUserApplied requires a signed-in user and then reports false', async () => {
        const { client } = mockSupabase({ userId: null });

        expect(await hasUserApplied(client, 'j-1')).toMatchObject({ data: false, status: 401 });
    });

    it('hasUserApplied is true when the Worker has an application for the posting', async () => {
        const { client, callsOn } = mockSupabase({
            userId: 'w-1',
            tables: { applications: { data: { id: 'a-1' } } },
        });

        expect(await hasUserApplied(client, 'j-1')).toEqual({
            data: true,
            error: null,
            status: 200,
        });
        expect(filtersOn(callsOn('applications'))).toEqual([
            ['eq', 'job_id', 'j-1'],
            ['eq', 'user_id', 'w-1'],
            ['maybeSingle'],
        ]);
    });

    it('hasUserApplied is false when there is no application', async () => {
        const { client } = mockSupabase({ tables: { applications: { data: null } } });

        expect((await hasUserApplied(client, 'j-1')).data).toBe(false);
    });
});

describe('getRecruiterApplications', () => {
    const applications = [
        { id: 'a-1', job_id: 'j-1', user_id: 'w-1', status: 'Applied' },
        { id: 'a-2', job_id: 'j-2', user_id: 'w-2', status: 'Interview' },
        { id: 'a-3', job_id: 'j-1', user_id: 'w-1', status: 'Rejected' },
    ];

    it('lists applications to the Recruiter postings, newest first, with each applicant', async () => {
        const profiles = [
            { id: 'w-1', first_name: 'Ada' },
            { id: 'w-2', first_name: 'Alan' },
        ];
        const { client, callsOn } = mockSupabase({
            userId: 'rec-1',
            tables: { applications: { data: applications }, profiles: { data: profiles } },
        });

        const { data } = await getRecruiterApplications(client);

        expect(data!.map((a) => [a.id, withApplicant(a).applicant?.first_name])).toEqual([
            ['a-1', 'Ada'],
            ['a-2', 'Alan'],
            ['a-3', 'Ada'],
        ]);
        expect(filtersOn(callsOn('applications'))).toEqual([
            ['eq', 'jobs.recruiter_id', 'rec-1'],
            ['order', 'applied_at', { ascending: false }],
        ]);
        // Each applicant is read once
        expect(callsOn('profiles')).toContainEqual(['in', 'id', ['w-1', 'w-2']]);
    });

    it('filters by posting and status, and can sort oldest first', async () => {
        const { client, callsOn } = mockSupabase({ tables: { applications: { data: [] } } });

        await getRecruiterApplications(client, {
            jobId: 'j-1',
            status: 'Interview',
            sort: 'oldest',
        });

        const calls = callsOn('applications');
        expect(calls).toContainEqual(['order', 'applied_at', { ascending: true }]);
        expect(calls).toContainEqual(['eq', 'job_id', 'j-1']);
        expect(calls).toContainEqual(['eq', 'status', 'Interview']);
    });

    it('does not read profiles when there are no applications', async () => {
        const { client, raw } = mockSupabase({ tables: { applications: { data: [] } } });

        expect((await getRecruiterApplications(client)).data).toEqual([]);
        expect(raw.from).not.toHaveBeenCalledWith('profiles');
    });

    it('shows an application whose applicant profile cannot be read without one', async () => {
        const { client } = mockSupabase({
            tables: { applications: { data: [applications[0]] }, profiles: { data: null } },
        });

        const { data } = await getRecruiterApplications(client);
        expect(withApplicant(data![0]).applicant).toBeNull();
    });

    it('passes on a database error', async () => {
        const error = { message: 'denied' };
        const { client } = mockSupabase({ tables: { applications: { error } } });

        expect(await getRecruiterApplications(client)).toEqual({ data: null, error, status: 400 });
    });
});

describe('getApplicationResume', () => {
    const application = {
        id: 'a-1',
        user_id: 'w-1',
        resume_id: 'r-1',
        applied_at: '2026-11-29T10:00:00Z',
        jobs: { title: 'Dev', company: 'Acme' },
    };
    const resume = { title: 'Main resume', file_path: 'w-1/cv.pdf' };
    const applicant = { first_name: 'Ada', last_name: 'Lovelace' };

    it('returns the application with the resume sent and the applicant', async () => {
        const { client, callsOn } = mockSupabase({
            tables: {
                applications: { data: application },
                resumes: { data: resume },
                profiles: { data: applicant },
            },
        });

        expect(await getApplicationResume(client, 'a-1')).toEqual({
            data: { ...application, resume, applicant },
            error: null,
            status: 200,
        });
        expect(callsOn('resumes')).toContainEqual(['eq', 'id', 'r-1']);
        expect(callsOn('profiles')).toContainEqual(['eq', 'id', 'w-1']);
    });

    it('returns nothing for an application without a resume', async () => {
        const { client, raw } = mockSupabase({
            tables: { applications: { data: { ...application, resume_id: null } } },
        });

        expect((await getApplicationResume(client, 'a-1')).data).toBeNull();
        expect(raw.from).not.toHaveBeenCalledWith('resumes');
    });

    it('returns nothing when the application is not visible to the user', async () => {
        const { client } = mockSupabase({ tables: { applications: { data: null } } });

        expect((await getApplicationResume(client, 'a-1')).data).toBeNull();
    });

    it('returns nothing when the resume cannot be read', async () => {
        const error = { message: 'denied' };
        const { client } = mockSupabase({
            tables: { applications: { data: application }, resumes: { data: null, error } },
        });

        expect(await getApplicationResume(client, 'a-1')).toEqual({
            data: null,
            error,
            status: 400,
        });
    });

    it('still shows the resume when the applicant profile is missing', async () => {
        const { client } = mockSupabase({
            tables: {
                applications: { data: application },
                resumes: { data: resume },
                profiles: { data: null },
            },
        });

        expect((await getApplicationResume(client, 'a-1')).data?.applicant).toBeNull();
    });
});

describe('getRecruiterApplication', () => {
    it('returns one application to the Recruiter postings with the applicant', async () => {
        const application = { id: 'a-1', user_id: 'w-1' };
        const applicant = { first_name: 'Ada' };
        const { client, callsOn } = mockSupabase({
            userId: 'rec-1',
            tables: { applications: { data: application }, profiles: { data: applicant } },
        });

        expect((await getRecruiterApplication(client, 'a-1')).data).toEqual({
            ...application,
            applicant,
        });
        expect(filtersOn(callsOn('applications'))).toEqual([
            ['eq', 'id', 'a-1'],
            ['eq', 'jobs.recruiter_id', 'rec-1'],
            ['single'],
        ]);
    });

    it('returns nothing for an application to another Recruiter posting', async () => {
        const error = { message: 'no rows', code: 'PGRST116' };
        const { client, raw } = mockSupabase({ tables: { applications: { data: null, error } } });

        expect(await getRecruiterApplication(client, 'a-1')).toEqual({
            data: null,
            error,
            status: 400,
        });
        expect(raw.from).not.toHaveBeenCalledWith('profiles');
    });

    it('returns the application without an applicant when the profile is missing', async () => {
        const { client } = mockSupabase({
            tables: { applications: { data: { id: 'a-1', user_id: 'w-1' } }, profiles: {} },
        });

        expect((await getRecruiterApplication(client, 'a-1')).data?.applicant).toBeNull();
    });
});

describe('notifications', () => {
    it('creates deadline reminders for a Worker before listing the latest 30', async () => {
        const rows = [{ id: 'n-1', title: 'Deadline soon' }];
        const { client, raw, callsOn } = mockSupabase({
            tables: { notifications: { data: rows } },
        });

        expect((await getNotifications(client, true)).data).toEqual(rows);
        expect(raw.rpc).toHaveBeenCalledWith('create_deadline_reminders');
        expect(filtersOn(callsOn('notifications'))).toEqual([
            ['order', 'created_at', { ascending: false }],
            ['limit', 30],
        ]);
    });

    it('creates no reminders for a Recruiter', async () => {
        const { client, raw } = mockSupabase();

        await getNotifications(client, false);

        expect(raw.rpc).not.toHaveBeenCalled();
    });

    it('markNotificationsRead stamps the given notifications with the time read', async () => {
        const { client, callsOn } = mockSupabase({ tables: { notifications: { status: 204 } } });

        expect(await markNotificationsRead(client, ['n-1', 'n-2'])).toEqual({
            error: null,
            status: 204,
        });
        const [update, filter] = callsOn('notifications');
        expect(update[0]).toBe('update');
        expect(Number.isNaN(Date.parse((update[1] as { read_at: string }).read_at))).toBe(false);
        expect(filter).toEqual(['in', 'id', ['n-1', 'n-2']]);
    });
});
