'use server';

import { blockedReason, describeGeminiError, generate, getGemini } from '@/lib/ai/gemini';
import { COVER_LETTER_SYSTEM_PROMPT, coverLetterPrompt } from '@/lib/ai/prompts';
import { createServerSupabase } from '@/lib/supabase/server';

export type CoverLetterResult = { letter: string } | { error: string };

/**
 * Writes a cover letter for the signed-in Worker, for the given posting, from
 * one of their resumes. Returns an error message instead of throwing, so the
 * page can show it.
 */
export async function generateCoverLetter(
    jobId: string,
    resumeId: string,
): Promise<CoverLetterResult> {
    const gemini = getGemini();
    if (!gemini) return { error: 'AI cover letters are not available on this site yet.' };

    const supabase = await createServerSupabase();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims.sub;
    if (!userId) return { error: 'You must be logged in.' };

    const [{ data: profile }, { data: job }, { data: resume }] = await Promise.all([
        supabase
            .from('profiles')
            .select('first_name, last_name, account_type')
            .eq('id', userId)
            .single(),
        supabase
            .from('jobs')
            .select('title, company, location, job_type, category, description')
            .eq('id', jobId)
            .single(),
        supabase
            .from('resumes')
            .select('title, summary, education, experience, skills, projects')
            .eq('id', resumeId)
            .eq('user_id', userId)
            .single(),
    ]);

    if (profile?.account_type !== 'Worker')
        return { error: 'Only Workers can write cover letters.' };
    if (!job) return { error: 'This job posting could not be found.' };
    if (!resume) return { error: 'Choose one of your resumes.' };

    try {
        const response = await generate(gemini, {
            contents: coverLetterPrompt(job, `${profile.first_name} ${profile.last_name}`, resume),
            config: { systemInstruction: COVER_LETTER_SYSTEM_PROMPT },
        });

        if (blockedReason(response) === 'blocked') {
            return { error: 'A cover letter could not be written for this posting.' };
        }

        const letter = response.text?.trim();
        return letter ? { letter } : { error: describeGeminiError(null) };
    } catch (error) {
        console.error('Cover letter generation failed:', error);
        return { error: describeGeminiError(error) };
    }
}
