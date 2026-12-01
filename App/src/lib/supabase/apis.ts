import { SupabaseClient } from '@supabase/supabase-js';

export async function getUserProfile(client: SupabaseClient) {
    const claims = await client.auth.getClaims();
    const { data, error, status } = await client
        .from('profiles')
        .select(`first_name, last_name, email, phone, postal_code, account_type, avatar_url, city, field, bio`)
        .eq('id', claims?.data?.claims.sub)
        .single();

    return { data, error, status };
}

export async function getUserResumes(client: SupabaseClient) {
    const claims = await client.auth.getClaims();
    const { data, error, status } = await client
        .from('resumes')
        .select(
            `id, title, summary, status, education, experience, skills, projects, file_path, file_name, updated_at`,
        )
        .eq('user_id', claims?.data?.claims.sub)
        .order('updated_at', { ascending: false });

    return { data, error, status };
}

export async function getUserResume(client: SupabaseClient, id: string) {
    const { data, error, status } = await client
        .from('resumes')
        .select(`title, summary, status, education, experience, skills, projects, updated_at`)
        .eq('id', id)
        .single();

    return { data, error, status };
}

export type JobFilters = {
    keyword?: string;
    location?: string;
    category?: string;
    jobType?: string;
};

export async function getJobs(client: SupabaseClient, filters: JobFilters = {}) {
    let query = client
        .from('jobs')
        .select(
            `id, title, company, description, location, category, job_type, salary_min, salary_max, application_deadline, created_at`,
        )
        .eq('status', 'Open')
        .order('created_at', { ascending: false });

    // Strip characters that would break the PostgREST `or` filter syntax
    const keyword = filters.keyword?.replace(/[,()%]/g, ' ').trim();
    if (keyword) {
        query = query.or(
            `title.ilike.%${keyword}%,company.ilike.%${keyword}%,description.ilike.%${keyword}%`,
        );
    }
    if (filters.location) query = query.eq('location', filters.location);
    if (filters.category) query = query.eq('category', filters.category);
    if (filters.jobType) query = query.eq('job_type', filters.jobType);

    const { data, error, status } = await query;

    return { data, error, status };
}

export async function getJobFilterOptions(client: SupabaseClient) {
    const { data, error, status } = await client
        .from('jobs')
        .select(`location, category`)
        .eq('status', 'Open');

    return { data, error, status };
}

export async function getJob(client: SupabaseClient, id: string) {
    const { data, error, status } = await client
        .from('jobs')
        .select(
            `id, title, company, description, location, category, job_type, salary_min, salary_max, status, application_deadline, recruiter_id, created_at`,
        )
        .eq('id', id)
        .single();

    return { data, error, status };
}

export async function getRecruiterJobs(client: SupabaseClient) {
    const claims = await client.auth.getClaims();
    const { data, error, status } = await client
        .from('jobs')
        .select(
            `id, title, company, description, location, category, job_type, salary_min, salary_max, status, application_deadline, created_at`,
        )
        .eq('recruiter_id', claims?.data?.claims.sub)
        .order('created_at', { ascending: false });

    return { data, error, status };
}

export async function getRecruiterJob(client: SupabaseClient, id: string) {
    const claims = await client.auth.getClaims();
    const { data, error, status } = await client
        .from('jobs')
        .select(
            `title, company, description, location, category, job_type, salary_min, salary_max, status, application_deadline`,
        )
        .eq('id', id)
        .eq('recruiter_id', claims?.data?.claims.sub)
        .single();

    return { data, error, status };
}

// Applying sends one of the Worker's resumes, which the recruiter can then read
export async function applyToJob(client: SupabaseClient, jobId: string, resumeId: string) {
    if (!resumeId) {
        return { data: null, error: new Error('Choose a resume to apply.'), status: 400 };
    }

    const { data: claimsData, error: claimsError } = await client.auth.getClaims();

    const userId = claimsData?.claims?.sub;

    if (claimsError || !userId) {
        return {
            data: null,
            error: claimsError ?? new Error('You must be logged in to apply.'),
            status: 401,
        };
    }

    const { data, error, status } = await client
        .from('applications')
        .insert({
            job_id: jobId,
            user_id: userId,
            resume_id: resumeId,
        })
        .select('id, job_id, user_id, resume_id, status, applied_at')
        .single();

    return { data, error, status };
}

export async function getUserApplications(client: SupabaseClient) {
    const { data: claimsData, error: claimsError } = await client.auth.getClaims();

    const userId = claimsData?.claims?.sub;

    if (claimsError || !userId) {
        return {
            data: null,
            error: claimsError ?? new Error('You must be logged in.'),
            status: 401,
        };
    }

    const { data, error, status } = await client
        .from('applications')
        .select(
            `
            id,
            job_id,
            status,
            applied_at,
            jobs (
                title,
                company,
                location,
                job_type
            )
        `,
        )
        .eq('user_id', userId)
        .order('applied_at', { ascending: false });

    return { data, error, status };
}

export async function hasUserApplied(client: SupabaseClient, jobId: string) {
    const { data: claimsData, error: claimsError } = await client.auth.getClaims();

    const userId = claimsData?.claims?.sub;

    if (claimsError || !userId) {
        return {
            data: false,
            error: claimsError ?? new Error('You must be logged in.'),
            status: 401,
        };
    }

    const { data, error, status } = await client
        .from('applications')
        .select('id')
        .eq('job_id', jobId)
        .eq('user_id', userId)
        .maybeSingle();

    return {
        data: !!data,
        error,
        status,
    };
}

export type RecruiterApplicationFilters = {
    jobId?: string;
    status?: string;
    sort?: 'newest' | 'oldest';
};

// Applications submitted to the current recruiter's job postings, with the applicant's profile
export async function getRecruiterApplications(
    client: SupabaseClient,
    filters: RecruiterApplicationFilters = {},
) {
    const claims = await client.auth.getClaims();

    // The inner join drops applications whose job belongs to another recruiter
    let query = client
        .from('applications')
        .select(`id, job_id, user_id, resume_id, status, applied_at, jobs!inner (title, company)`)
        .eq('jobs.recruiter_id', claims?.data?.claims.sub)
        .order('applied_at', { ascending: filters.sort === 'oldest' });

    if (filters.jobId) query = query.eq('job_id', filters.jobId);
    if (filters.status) query = query.eq('status', filters.status);

    const { data, error, status } = await query;

    if (error || !data || data.length === 0) return { data, error, status };

    const applicantIds = [...new Set(data.map((application) => application.user_id))];
    const { data: profiles } = await client
        .from('profiles')
        .select(`id, first_name, last_name, email, phone`)
        .in('id', applicantIds);

    const profilesById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

    return {
        data: data.map((application) => ({
            ...application,
            applicant: profilesById.get(application.user_id) ?? null,
        })),
        error,
        status,
    };
}

// The resume sent with an application. Row security lets the Worker who applied
// and the recruiter who owns the posting read it; anyone else gets no row.
export async function getApplicationResume(client: SupabaseClient, applicationId: string) {
    const {
        data: application,
        error,
        status,
    } = await client
        .from('applications')
        .select(`id, user_id, resume_id, applied_at, jobs!inner (title, company)`)
        .eq('id', applicationId)
        .maybeSingle();

    if (error || !application?.resume_id) return { data: null, error, status };

    const [{ data: resume, error: resumeError, status: resumeStatus }, { data: applicant }] =
        await Promise.all([
            client
                .from('resumes')
                .select(
                    `title, summary, education, experience, skills, projects, file_path, file_name`,
                )
                .eq('id', application.resume_id)
                .maybeSingle(),
            client
                .from('profiles')
                .select(`first_name, last_name, email, phone`)
                .eq('id', application.user_id)
                .maybeSingle(),
        ]);

    if (resumeError || !resume) return { data: null, error: resumeError, status: resumeStatus };

    return {
        data: { ...application, resume, applicant: applicant ?? null },
        error: null,
        status: resumeStatus,
    };
}

// One application to the current recruiter's postings, with the applicant's profile.
// The resume sent with it has its own page (getApplicationResume).
export async function getRecruiterApplication(client: SupabaseClient, id: string) {
    const claims = await client.auth.getClaims();

    // The inner join returns nothing when the posting belongs to another recruiter
    const { data, error, status } = await client
        .from('applications')
        .select(`id, job_id, user_id, resume_id, status, applied_at, jobs!inner (title, company)`)
        .eq('id', id)
        .eq('jobs.recruiter_id', claims?.data?.claims.sub)
        .single();

    if (error || !data) return { data: null, error, status };

    const { data: applicant } = await client
        .from('profiles')
        .select(`first_name, last_name, email, phone, postal_code, avatar_url`)
        .eq('id', data.user_id)
        .maybeSingle();

    return { data: { ...data, applicant: applicant ?? null }, error: null, status };
}

// Saved jobs: row security only returns the current Worker's own rows
export async function isJobSaved(client: SupabaseClient, jobId: string) {
    const { data, error, status } = await client
        .from('saved_jobs')
        .select('job_id')
        .eq('job_id', jobId)
        .maybeSingle();

    return { data: !!data, error, status };
}

export async function saveJob(client: SupabaseClient, jobId: string) {
    // user_id defaults to auth.uid() in the database
    const { error, status } = await client.from('saved_jobs').insert({ job_id: jobId });

    return { error, status };
}

export async function unsaveJob(client: SupabaseClient, jobId: string) {
    const { error, status } = await client.from('saved_jobs').delete().eq('job_id', jobId);

    return { error, status };
}

export async function getSavedJobs(client: SupabaseClient) {
    const { data, error, status } = await client
        .from('saved_jobs')
        .select(
            `job_id, created_at, jobs (id, title, company, location, category, job_type, salary_min, salary_max, status, application_deadline, created_at)`,
        )
        .order('created_at', { ascending: false });

    return { data, error, status };
}

export type CandidateType = {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    postal_code: string;
    avatar_url: string | null;
    skills: string[];
    is_favorite: boolean;
};

// Workers matching `search` by name, email or resume skill; only Recruiters get results
export async function searchCandidates(
    client: SupabaseClient,
    search: string,
    onlyFavorites = false,
) {
    const { data, error, status } = await client.rpc('search_candidates', {
        search,
        only_favorites: onlyFavorites,
    });

    return { data: data as CandidateType[] | null, error, status };
}

export async function addFavoriteCandidate(client: SupabaseClient, candidateId: string) {
    // recruiter_id defaults to auth.uid() in the database
    const { error, status } = await client
        .from('favorite_candidates')
        .insert({ candidate_id: candidateId });

    return { error, status };
}

export async function removeFavoriteCandidate(client: SupabaseClient, candidateId: string) {
    const { error, status } = await client
        .from('favorite_candidates')
        .delete()
        .eq('candidate_id', candidateId);

    return { error, status };
}

export type NotificationType = {
    id: string;
    // Set by the database: application_status, new_application, new_job, job_expiring
    type: string;
    title: string;
    message: string;
    link: string;
    read_at: string | null;
    created_at: string;
};

// The signed-in user's latest notifications; row security only returns their own.
// Workers first get reminders for saved jobs whose application_deadline is close.
export async function getNotifications(client: SupabaseClient, isWorker: boolean) {
    if (isWorker) await client.rpc('create_deadline_reminders');

    const { data, error, status } = await client
        .from('notifications')
        .select('id, type, title, message, link, read_at, created_at')
        .order('created_at', { ascending: false })
        .limit(30);

    return { data: data as NotificationType[] | null, error, status };
}

export async function markNotificationsRead(client: SupabaseClient, ids: string[]) {
    const { error, status } = await client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('id', ids);

    return { error, status };
}

export async function getCandidateDetail(client: SupabaseClient, candidateId: string){
    const [profile, resumes] = await Promise.all([
        client
            .from('profiles')
            .select('first_name, last_name, email, phone, postal_code, avatar_url, city, field,bio')
            .eq('id', candidateId)
            .eq('account_type', 'Worker')
            .maybeSingle(),
        client
            .from('resumes')
            .select(
                'id, title, summary, education, experience, skills, projects, file_path, file_name, updated_at',
            )
            .eq('user_id', candidateId)
            .neq('status', 'Archived')
            .order('updated_at', {ascending: false}),
    ]);
    return {
        profile: profile.data,
        resumes: resumes.data ?? [],
        error: profile.error ?? resumes.error,
    };
}

