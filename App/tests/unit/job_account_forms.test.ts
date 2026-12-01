import { describe, expect, it } from 'vitest';

import {
    accountFormSchema,
    loginFormSchema,
    passwordFormSchema,
    signupFormSchema,
} from '@/utils/forms/auth';
import { jobSchema } from '@/utils/forms/jobs';

// The posting editor (US-08) and the sign-in, sign-up and account forms. The
// sign-up phone and postal code patterns have their own tests in forms.test.ts.

/** The messages of a failed parse, by field path. */
function errors(result: {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
    expect(result.success).toBe(false);
    return Object.fromEntries(
        result.error!.issues.map((issue) => [issue.path.join('.'), issue.message]),
    );
}

const validJob = {
    title: ' Junior Developer ',
    company: 'Acme',
    location: 'Montreal',
    category: 'Software',
    job_type: 'Full-time',
    status: 'Draft',
    salary_min: 50000,
    salary_max: 65000,
    description: ' Build things. ',
    application_deadline: '2026-12-31',
};

describe('jobSchema', () => {
    it('accepts a complete posting and trims its text', () => {
        const job = jobSchema.parse(validJob);

        expect(job.title).toBe('Junior Developer');
        expect(job.description).toBe('Build things.');
    });

    it('accepts a posting with no salary and no deadline', () => {
        const job = { ...validJob, salary_min: null, salary_max: null, application_deadline: null };

        expect(jobSchema.safeParse(job).success).toBe(true);
    });

    it('requires the title, company, location and category', () => {
        const job = { ...validJob, title: ' ', company: '', location: '', category: '  ' };

        expect(errors(jobSchema.safeParse(job))).toEqual({
            title: 'Title is required.',
            company: 'Company is required.',
            location: 'Location is required.',
            category: 'Category is required.',
        });
    });

    it('refuses an unknown job type or status', () => {
        const messages = errors(
            jobSchema.safeParse({ ...validJob, job_type: 'Gig', status: 'Live' }),
        );

        expect(messages.job_type).toBe('Invalid job type.');
        expect(messages.status).toBe('Invalid job status.');
    });

    it('refuses a negative salary', () => {
        expect(errors(jobSchema.safeParse({ ...validJob, salary_min: -1 }))).toEqual({
            salary_min: 'Salary cannot be negative.',
        });
    });

    it('refuses a salary that is not a number', () => {
        expect(errors(jobSchema.safeParse({ ...validJob, salary_max: '70k' }))).toEqual({
            salary_max: 'Salary must be a number.',
        });
    });

    it('refuses a maximum below the minimum, on the maximum field', () => {
        expect(
            errors(jobSchema.safeParse({ ...validJob, salary_min: 70000, salary_max: 60000 })),
        ).toEqual({ salary_max: 'Maximum salary must be at least the minimum.' });
    });

    it('accepts an equal minimum and maximum, or only one of them', () => {
        expect(jobSchema.safeParse({ ...validJob, salary_min: 20, salary_max: 20 }).success).toBe(
            true,
        );
        expect(
            jobSchema.safeParse({ ...validJob, salary_min: 90000, salary_max: null }).success,
        ).toBe(true);
    });

    it('refuses a deadline that is not a real date', () => {
        for (const deadline of ['31/12/2026', '2026-13-01', 'tomorrow']) {
            expect(
                errors(jobSchema.safeParse({ ...validJob, application_deadline: deadline })),
            ).toEqual({
                application_deadline: 'Enter a valid date.',
            });
        }
    });
});

describe('loginFormSchema', () => {
    it('accepts an email and a password', () => {
        expect(
            loginFormSchema.safeParse({ email: 'ada@example.test', password: 'secret' }).success,
        ).toBe(true);
    });

    it('refuses an invalid email and an empty password', () => {
        expect(errors(loginFormSchema.safeParse({ email: 'ada', password: '  ' }))).toEqual({
            email: 'Invalid email address.',
            password: 'Password is required.',
        });
    });
});

const validSignup = {
    first_name: 'Ada',
    last_name: 'Lovelace',
    account_type: 'Worker',
    email: 'ada@example.test',
    phone: '514-555-0100',
    postal_code: 'H3G 1M8',
    password: 'secret1',
};

describe('signupFormSchema', () => {
    it('accepts a Worker or a Recruiter', () => {
        expect(signupFormSchema.safeParse(validSignup).success).toBe(true);
        expect(
            signupFormSchema.safeParse({ ...validSignup, account_type: 'Recruiter' }).success,
        ).toBe(true);
    });

    it('needs names of at least two letters and a password of at least six', () => {
        expect(
            errors(
                signupFormSchema.safeParse({
                    ...validSignup,
                    first_name: 'A',
                    last_name: ' B ',
                    password: '12345',
                }),
            ),
        ).toEqual({
            first_name: 'First name must be minimum 2 characters.',
            last_name: 'Last name must be minimum 2 characters.',
            password: 'Password must be minimum 6 characters.',
        });
    });

    it('refuses any other account type', () => {
        expect(
            errors(signupFormSchema.safeParse({ ...validSignup, account_type: 'Admin' })),
        ).toEqual({ account_type: 'Invalid account type.' });
    });
});

describe('accountFormSchema', () => {
    // The professional profile fields added for US-01 (#107).
    const professional = { city: 'Montreal', field: 'Software engineering', bio: '' };

    it('is the sign-up form without the account type and password, plus the professional profile', () => {
        const account = {
            first_name: validSignup.first_name,
            last_name: validSignup.last_name,
            email: validSignup.email,
            phone: validSignup.phone,
            postal_code: validSignup.postal_code,
            ...professional,
        };

        expect(accountFormSchema.parse({ ...validSignup, ...professional })).toEqual(account);
        expect(Object.keys(accountFormSchema.shape)).not.toContain('password');
        expect(Object.keys(accountFormSchema.shape)).not.toContain('account_type');
    });

    it('limits the length of the professional profile', () => {
        const result = accountFormSchema.safeParse({
            ...validSignup,
            ...professional,
            bio: 'x'.repeat(501),
        });
        expect(errors(result).bio).toBe('Bio must be maximum 500 characters.');
    });
});

describe('passwordFormSchema', () => {
    it('accepts two identical passwords', () => {
        expect(
            passwordFormSchema.safeParse({ password: 'secret1', confirm_password: 'secret1' })
                .success,
        ).toBe(true);
    });

    it('reports different passwords on the confirmation field', () => {
        expect(
            errors(
                passwordFormSchema.safeParse({ password: 'secret1', confirm_password: 'secret2' }),
            ),
        ).toEqual({ confirm_password: 'Both password must be identicals.' });
    });

    it('applies the sign-up password length rule', () => {
        expect(
            errors(passwordFormSchema.safeParse({ password: 'abc', confirm_password: 'abc' })),
        ).toEqual({ password: 'Password must be minimum 6 characters.' });
    });
});
