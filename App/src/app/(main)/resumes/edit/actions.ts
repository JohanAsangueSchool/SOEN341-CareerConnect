'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createServerSupabase } from '@/lib/supabase/server';
import { resumeSchema, resumeSchemaType } from '@/utils/forms/resumes';
import { validRequestStatus } from '@/utils/function';

// Server Actions can be called with any payload, so the values are checked
// again here: only the resume's own fields reach the database.

export async function createResume(values: resumeSchemaType) {
    const supabase = await createServerSupabase();
    const claims = await supabase.auth.getClaims();
    const user_id = claims.data?.claims.sub;

    const { error, status } = await supabase
        .from('resumes')
        .insert({
            ...resumeSchema.parse(values),
            user_id: user_id,
        })
        .select();

    if (!validRequestStatus(status) || error) throw error;

    revalidatePath('/resumes', 'layout');
    redirect('/resumes');
}

export async function updateResume(resume_id: string, values: resumeSchemaType) {
    const supabase = await createServerSupabase();

    const { data, error, status } = await supabase
        .from('resumes')
        .update({
            ...resumeSchema.parse(values),
            updated_at: new Date(),
        })
        .eq('id', resume_id)
        .select('id');

    if (!validRequestStatus(status) || error) throw error;
    // Row security silently skips resumes that are not the user's own.
    if (!data || data.length === 0) throw new Error('Resume not found.');

    revalidatePath('/resumes', 'layout');
    redirect('/resumes');
}
