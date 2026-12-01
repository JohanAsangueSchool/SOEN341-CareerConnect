'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createServerSupabase } from '@/lib/supabase/server';
import { loginFormSchema, loginFormSchemaType } from '@/utils/forms/auth';

export async function login(data: loginFormSchemaType) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signInWithPassword(loginFormSchema.parse(data));

    if (error) throw error;

    revalidatePath('/', 'layout');
    redirect('/');
}
