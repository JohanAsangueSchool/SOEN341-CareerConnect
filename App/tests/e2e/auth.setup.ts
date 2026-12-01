import { test as setup } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { RECRUITER_STATE, WORKER_STATE, recruiter, requireEnv, signIn, worker } from './helpers';

// Signing in once per role and reusing the stored session keeps the rest of the
// suite from repeating the login flow for every test.

/**
 * Deletes the resumes earlier runs left on the shared Worker account (titles
 * start with "[E2E]"), and their files. Several resume tests do not clean up
 * after themselves, and hundreds of leftovers made the Resumes page too slow
 * for the upload tests. Row security keeps any resume sent with an application,
 * which recruiter tests still need. Never signs out: that would end the
 * account's sessions everywhere.
 */
setup('remove resumes left by earlier runs', async () => {
    const supabase = createClient(
        requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
        requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error: signInError } = await supabase.auth.signInWithPassword({
        email: worker.email,
        password: worker.password,
    });
    if (signInError) throw signInError;

    const { data: deleted, error } = await supabase
        .from('resumes')
        .delete()
        .like('title', '[E2E]%')
        .select('file_path');
    if (error) throw error;

    const files = (deleted ?? []).map((row) => row.file_path).filter(Boolean) as string[];
    if (files.length > 0) await supabase.storage.from('resume-files').remove(files);
    console.log(`Removed ${deleted?.length ?? 0} leftover test resumes.`);
});

setup('authenticate as a Worker', async ({ page }) => {
    await signIn(page, worker.email, worker.password);
    await page.context().storageState({ path: WORKER_STATE });
});

setup('authenticate as a Recruiter', async ({ page }) => {
    await signIn(page, recruiter.email, recruiter.password);
    await page.context().storageState({ path: RECRUITER_STATE });
});
