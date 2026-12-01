'use server';

import type { Part } from '@google/genai';

import { blockedReason, describeGeminiError, generate, getGemini } from '@/lib/ai/gemini';
import { FEEDBACK_JSON_SCHEMA, FEEDBACK_SYSTEM_PROMPT, feedbackPrompt } from '@/lib/ai/prompts';
import { FeedbackSchema, ResumeFeedback } from '@/lib/ai/resume_feedback';
import { createServerSupabase } from '@/lib/supabase/server';
import { RESUME_FILE_BUCKET } from '@/lib/supabase/storage';

export type ResumeFeedbackResult =
    { feedback: ResumeFeedback; readFile: boolean; skippedFile: string | null } | { error: string };

/**
 * Reviews one of the signed-in Worker's resumes with Google Gemini: its uploaded PDF
 * if it has one, and its form fields. Returns an error message instead of
 * throwing, so the page can show it.
 */
export async function getResumeFeedback(resumeId: string): Promise<ResumeFeedbackResult> {
    const gemini = getGemini();
    if (!gemini) return { error: 'AI feedback is not available on this site yet.' };

    const supabase = await createServerSupabase();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims.sub;
    if (!userId) return { error: 'You must be logged in.' };

    const { data: resume } = await supabase
        .from('resumes')
        .select('title, summary, education, experience, skills, projects, file_path, file_name')
        .eq('id', resumeId)
        .eq('user_id', userId)
        .single();
    if (!resume) return { error: 'This resume could not be found.' };

    const parts: Part[] = [];
    let readFile = false;
    let skippedFile: string | null = null;

    // Gemini reads PDFs directly. Word files are not read yet (Sprint 4), so
    // the feedback then comes from the form fields only.
    if (resume.file_path?.toLowerCase().endsWith('.pdf')) {
        const { data: file } = await supabase.storage
            .from(RESUME_FILE_BUCKET)
            .download(resume.file_path);
        if (file) {
            parts.push({
                inlineData: {
                    mimeType: 'application/pdf',
                    data: Buffer.from(await file.arrayBuffer()).toString('base64'),
                },
            });
            readFile = true;
        }
    } else if (resume.file_path) {
        skippedFile = resume.file_name ?? 'The uploaded file';
    }

    parts.push({ text: feedbackPrompt(resume, readFile) });

    try {
        const response = await generate(gemini, {
            contents: [{ role: 'user', parts }],
            config: {
                systemInstruction: FEEDBACK_SYSTEM_PROMPT,
                responseMimeType: 'application/json',
                responseJsonSchema: FEEDBACK_JSON_SCHEMA,
            },
        });

        const blocked = blockedReason(response);
        if (blocked === 'blocked') return { error: 'Feedback could not be given for this resume.' };
        if (blocked) return { error: describeGeminiError(null) };

        // The schema constrains the answer; checking it again keeps a malformed
        // reply from reaching the page.
        const parsed = FeedbackSchema.safeParse(JSON.parse(response.text!));
        if (!parsed.success) return { error: describeGeminiError(null) };

        return { feedback: parsed.data, readFile, skippedFile };
    } catch (error) {
        console.error('Resume feedback failed:', error);
        return { error: describeGeminiError(error) };
    }
}
