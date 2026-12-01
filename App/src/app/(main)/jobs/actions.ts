'use server';

import { blockedReason, describeGeminiError, generate, getGemini } from '@/lib/ai/gemini';
import { MatchSchema, pickRecommendations } from '@/lib/ai/job_matching';
import { MATCH_JSON_SCHEMA, MATCH_SYSTEM_PROMPT, matchingPrompt } from '@/lib/ai/prompts';
import { createServerSupabase } from '@/lib/supabase/server';

export type RecommendedJob = {
    id: string;
    title: string;
    company: string;
    location: string;
    job_type: string;
    deadline: string | null;
    match: 'Strong' | 'Good';
    reason: string;
};

export type JobRecommendationsResult =
    { recommendations: RecommendedJob[] } | { needsResume: true } | { error: string };

/** How many open postings Gemini compares, newest first. Keeps the prompt small. */
const MAX_POSTINGS = 40;

/** How many of the Worker's resumes are sent, most recently updated first. */
const MAX_RESUMES = 3;

/**
 * Recommends open postings to the signed-in Worker with Google Gemini, from
 * their resumes. Postings they already applied to, or whose deadline passed,
 * are left out. Returns an error message instead of throwing, so the page can
 * show it.
 */
export async function getJobRecommendations(): Promise<JobRecommendationsResult> {
    const gemini = getGemini();
    if (!gemini) return { error: 'AI job recommendations are not available on this site yet.' };

    const supabase = await createServerSupabase();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims.sub;
    if (!userId) return { error: 'You must be logged in.' };

    const today = new Date().toISOString().slice(0, 10);

    const [{ data: profile }, { data: resumes }, { data: jobs }, { data: applied }] =
        await Promise.all([
            supabase.from('profiles').select('account_type, postal_code').eq('id', userId).single(),
            supabase
                .from('resumes')
                .select('title, summary, education, experience, skills, projects')
                .eq('user_id', userId)
                .neq('status', 'Archived')
                .order('updated_at', { ascending: false })
                .limit(MAX_RESUMES),
            supabase
                .from('jobs')
                .select(
                    'id, title, company, description, location, category, job_type, application_deadline',
                )
                .eq('status', 'Open')
                .or(`application_deadline.is.null,application_deadline.gte.${today}`)
                .order('created_at', { ascending: false })
                .limit(MAX_POSTINGS + 20),
            supabase.from('applications').select('job_id').eq('user_id', userId),
        ]);

    if (profile?.account_type !== 'Worker') {
        return { error: 'Only Workers get job recommendations.' };
    }
    if (!resumes || resumes.length === 0) return { needsResume: true };

    const appliedIds = new Set((applied ?? []).map((application) => application.job_id));
    const candidates = (jobs ?? []).filter((job) => !appliedIds.has(job.id)).slice(0, MAX_POSTINGS);
    if (candidates.length === 0) return { recommendations: [] };

    const byRef = new Map(candidates.map((job, index) => [`J${index + 1}`, job]));

    try {
        const response = await generate(gemini, {
            contents: matchingPrompt(profile.postal_code, resumes, byRef),
            config: {
                systemInstruction: MATCH_SYSTEM_PROMPT,
                responseMimeType: 'application/json',
                responseJsonSchema: MATCH_JSON_SCHEMA,
            },
        });

        const blocked = blockedReason(response);
        if (blocked === 'blocked') return { error: 'Recommendations could not be made right now.' };
        if (blocked) return { error: describeGeminiError(null) };

        // The schema constrains the answer; checking it again keeps a malformed
        // reply from reaching the page.
        const parsed = MatchSchema.safeParse(JSON.parse(response.text!));
        if (!parsed.success) return { error: describeGeminiError(null) };

        // Drop references that are not in the list, and repeats.
        const recommendations: RecommendedJob[] = pickRecommendations(
            parsed.data.recommendations,
            byRef,
        ).map(({ job, match, reason }) => ({
            id: job.id,
            title: job.title,
            company: job.company,
            location: job.location,
            job_type: job.job_type,
            deadline: job.application_deadline,
            match,
            reason,
        }));

        return { recommendations };
    } catch (error) {
        console.error('Job recommendations failed:', error);
        return { error: describeGeminiError(error) };
    }
}
