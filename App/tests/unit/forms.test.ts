import { describe, expect, it } from 'vitest';

import { signupFormSchema } from '@/utils/forms/auth';
import { resumeExperienceSchema, resumeProjectSchema } from '@/utils/forms/resumes';

const { phone, postal_code } = signupFormSchema.shape;

describe('resume project link', () => {
    const project = (link: string) => ({ title: 'Study Buddy', description: '', link });

    it('may be left empty, as the form starts it', () => {
        expect(resumeProjectSchema.safeParse(project('')).success).toBe(true);
    });

    it('accepts a full link', () => {
        expect(resumeProjectSchema.safeParse(project('https://example.com/app')).success).toBe(
            true,
        );
    });

    it('rejects text that is not a link', () => {
        expect(resumeProjectSchema.safeParse(project('my app')).success).toBe(false);
    });
});

describe('resume experience end month', () => {
    const job = { establishment: 'Maplewood', position: 'Intern', description: '' };

    it('may be left out for an ongoing job', () => {
        const parsed = resumeExperienceSchema.safeParse({ ...job, startMonth: '2025-05' });
        expect(parsed.success).toBe(true);
    });

    it('parses the same after a round trip, as the server action parses again', () => {
        const first = resumeExperienceSchema.parse({
            ...job,
            startMonth: '2025-05',
            endMonth: '2025-08',
        });
        expect(resumeExperienceSchema.parse(first)).toEqual(first);
    });
});

describe('sign-up phone number', () => {
    it.each(['514-555-1234', ' 514-555-1234 '])('accepts %j', (value) => {
        expect(phone.safeParse(value).success).toBe(true);
    });

    it.each(['5145551234', '514-555-12345', '514 555 1234', 'abc-def-ghij'])(
        'rejects %j',
        (value) => {
            expect(phone.safeParse(value).success).toBe(false);
        },
    );
});

describe('sign-up postal code', () => {
    it('accepts a Canadian postal code', () => {
        expect(postal_code.safeParse('H3G 1M8').success).toBe(true);
    });

    it.each(['H3G1M8', 'h3g 1m8', '123 456', 'H3G 1M'])('rejects %j', (value) => {
        expect(postal_code.safeParse(value).success).toBe(false);
    });
});
