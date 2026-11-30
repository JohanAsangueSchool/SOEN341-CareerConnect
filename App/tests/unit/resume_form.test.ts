import { describe, expect, it } from 'vitest';

import {
    resumeEducationSchema,
    resumeExperienceSchema,
    resumeProjectSchema,
    resumeSchema,
    resumeSkillSchema,
} from '@/utils/forms/resumes';

// The rules the resume editor (US-03) checks before saving.

const validResume = {
    title: '  Software developer  ',
    summary: ' Builds web apps. ',
    status: 'Active',
    education: [
        {
            establishment: 'Concordia University',
            program: 'BEng Software Engineering',
            startMonth: '2023-09',
            description: '',
        },
    ],
    experience: [
        {
            establishment: 'Acme',
            position: 'Intern',
            startMonth: '2025-05',
            endMonth: '2025-08',
            description: 'Wrote tests.',
        },
    ],
    skills: [{ name: 'TypeScript', description: '' }],
    projects: [
        { title: 'CareerConnect', link: 'https://github.com/example/repo', description: '' },
    ],
};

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

describe('resumeSchema', () => {
    it('accepts a complete resume and trims its text', () => {
        const result = resumeSchema.parse(validResume);

        expect(result.title).toBe('Software developer');
        expect(result.summary).toBe('Builds web apps.');
    });

    it('turns month inputs into dates and leaves a missing end month empty', () => {
        const result = resumeSchema.parse(validResume);

        expect(result.education[0].startMonth).toBeInstanceOf(Date);
        expect(result.education[0].startMonth.getUTCFullYear()).toBe(2023);
        expect(result.education[0].endMonth).toBeUndefined();
        expect(result.experience[0].endMonth).toBeInstanceOf(Date);
    });

    it('accepts a resume with every list empty', () => {
        const empty = { ...validResume, education: [], experience: [], skills: [], projects: [] };

        expect(resumeSchema.safeParse(empty).success).toBe(true);
    });

    it('requires a title that is more than spaces', () => {
        expect(errors(resumeSchema.safeParse({ ...validResume, title: '   ' }))).toEqual({
            title: 'Title is required.',
        });
    });

    it.each(['Draft', 'Active', 'Archived'])('accepts the %s status', (status) => {
        expect(resumeSchema.safeParse({ ...validResume, status }).success).toBe(true);
    });

    it('refuses any other status', () => {
        expect(errors(resumeSchema.safeParse({ ...validResume, status: 'Public' }))).toEqual({
            status: 'Invalid resume status.',
        });
    });

    it('reports a problem inside a list entry at that entry', () => {
        const resume = {
            ...validResume,
            skills: [
                { name: 'Go', description: '' },
                { name: ' ', description: '' },
            ],
        };

        expect(errors(resumeSchema.safeParse(resume))).toEqual({
            'skills.1.name': 'Skill name is required',
        });
    });
});

describe('resume entries', () => {
    it('education needs an establishment, a program and a start month', () => {
        const result = resumeEducationSchema.safeParse({
            establishment: '',
            program: '',
            startMonth: undefined,
            description: '',
        });

        expect(errors(result)).toEqual({
            establishment: 'Education establishment is required',
            program: 'Education program is required',
            startMonth: 'Start month is required.',
        });
    });

    it('experience needs an establishment, a position and a valid start month', () => {
        const result = resumeExperienceSchema.safeParse({
            establishment: ' ',
            position: '',
            startMonth: 'not a date',
            description: '',
        });

        expect(errors(result)).toEqual({
            establishment: 'Work establishment is required',
            position: 'Work position is required',
            startMonth: 'Start month is required.',
        });
    });

    it('a skill description may be empty', () => {
        expect(resumeSkillSchema.safeParse({ name: 'SQL', description: '' }).success).toBe(true);
    });

    it('a project needs a title and a full URL', () => {
        expect(
            resumeProjectSchema.safeParse({
                title: 'Site',
                link: 'https://a.test',
                description: '',
            }).success,
        ).toBe(true);

        const result = resumeProjectSchema.safeParse({
            title: '',
            link: 'not a url',
            description: '',
        });
        const messages = errors(result);
        expect(messages.title).toBe('Project title is required');
        expect(messages).toHaveProperty('link');
    });
});
