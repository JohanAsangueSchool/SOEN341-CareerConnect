'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createServerSupabase } from '@/lib/supabase/server';
import { signupFormSchema, signupFormSchemaType } from '@/utils/forms/auth';

export async function signup(data: signupFormSchemaType) {
    const supabase = await createServerSupabase();

    // Checked again on the server: everything except the email and password is
    // stored as the new user's profile data, so it must be the form's fields only.
    const { email, password, ...others } = signupFormSchema.parse(data);
    const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: others,
        },
    });

    if (error) throw error;

    revalidatePath('/', 'layout');
    redirect('/');
}
