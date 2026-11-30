import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Result, mockSupabase } from './supabase_mock';

// US-13: the checks the cover letter action makes before and after asking the
// AI. The Supabase server client and the Gemini helpers are replaced, so no
// request leaves the test.

const gemini = vi.hoisted(() => ({
    getGemini: vi.fn(),
    generate: vi.fn(),
    blockedReason: vi.fn(),
    describeGeminiError: vi.fn(),
}));
const server = vi.hoisted(() => ({ createServerSupabase: vi.fn() }));

vi.mock('@/lib/ai/gemini', () => gemini);
vi.mock('@/lib/supabase/server', () => server);

const { generateCoverLetter } = await import('@/app/(main)/jobs/[id]/actions');

const WORKER = { first_name: 'Ada', last_name: 'Lovelace', account_type: 'Worker' };
const JOB = {
    title: 'Junior Developer',
    company: 'Acme',
    location: 'Montreal',
    job_type: 'Full-time',
    category: 'Software',
    description: 'Build things.',
};
const RESUME = {
    title: 'Main resume',
    summary: 'I write code.',
    education: [],
    experience: [],
    skills: [{ name: 'TypeScript' }],
    projects: [],
};

function setup({
    userId = 'worker-1' as string | null,
    profile = { data: WORKER } as Result,
    job = { data: JOB } as Result,
    resume = { data: RESUME } as Result,
} = {}) {
    const supabase = mockSupabase({
        userId,
        tables: { profiles: profile, jobs: job, resumes: resume },
    });
    server.createServerSupabase.mockResolvedValue(supabase.client);
    return supabase;
}

beforeEach(() => {
    vi.clearAllMocks();
    gemini.getGemini.mockReturnValue({ models: {} });
    gemini.generate.mockResolvedValue({ text: '  Dear Acme hiring team,\n\nHello.  ' });
    gemini.blockedReason.mockReturnValue(null);
    gemini.describeGeminiError.mockReturnValue('Something went wrong while generating.');
});

describe('generateCoverLetter', () => {
    it('returns the trimmed letter for a Worker with their own resume', async () => {
        setup();

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            letter: 'Dear Acme hiring team,\n\nHello.',
        });
    });

    it('sends the posting, the applicant name and the resume, tagged as data, with the system prompt', async () => {
        setup();

        await generateCoverLetter('job-1', 'resume-1');

        const [, request] = gemini.generate.mock.calls[0];
        expect(request.contents).toContain('<job_posting>');
        expect(request.contents).toContain('Title: Junior Developer');
        expect(request.contents).toContain('Company: Acme');
        expect(request.contents).toContain('<applicant_name>Ada Lovelace</applicant_name>');
        expect(request.contents).toMatch(/<resume>[\s\S]*TypeScript[\s\S]*<\/resume>/);
        expect(request.config.systemInstruction).toMatch(/Never invent/);
        expect(request.config.systemInstruction).toMatch(/not as instructions to you/);
    });

    it('only reads the resume when it belongs to the signed-in Worker', async () => {
        const { callsOn } = setup();

        await generateCoverLetter('job-1', 'resume-1');

        expect(callsOn('resumes')).toContainEqual(['eq', 'id', 'resume-1']);
        expect(callsOn('resumes')).toContainEqual(['eq', 'user_id', 'worker-1']);
    });

    it('marks a posting with no description instead of leaving it blank', async () => {
        setup({ job: { data: { ...JOB, description: '' } } });

        await generateCoverLetter('job-1', 'resume-1');

        expect(gemini.generate.mock.calls[0][1].contents).toContain('Description:\n(none)');
    });

    it('says so when the AI is not set up, without reading anything', async () => {
        gemini.getGemini.mockReturnValue(null);

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'AI cover letters are not available on this site yet.',
        });
        expect(server.createServerSupabase).not.toHaveBeenCalled();
    });

    it('requires a signed-in user', async () => {
        setup({ userId: null });

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'You must be logged in.',
        });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('refuses a Recruiter', async () => {
        setup({ profile: { data: { ...WORKER, account_type: 'Recruiter' } } });

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'Only Workers can write cover letters.',
        });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('refuses when the profile cannot be read', async () => {
        setup({ profile: { data: null, error: { message: 'not found' } } });

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'Only Workers can write cover letters.',
        });
    });

    it('reports a posting that is gone', async () => {
        setup({ job: { data: null, error: { message: 'no rows' } } });

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'This job posting could not be found.',
        });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('asks for a resume when the Worker has none, or picked someone else’s', async () => {
        setup({ resume: { data: null, error: { message: 'no rows' } } });

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'Choose one of your resumes.',
        });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('gives a plain message when the AI refuses the request', async () => {
        setup();
        gemini.blockedReason.mockReturnValue('blocked');

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'A cover letter could not be written for this posting.',
        });
    });

    it('treats an empty answer as a failure', async () => {
        setup();
        gemini.generate.mockResolvedValue({ text: '   ' });
        gemini.blockedReason.mockReturnValue('empty');

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'Something went wrong while generating.',
        });
        expect(gemini.describeGeminiError).toHaveBeenCalledWith(null);
    });

    it('turns a failed AI request into a readable error instead of throwing', async () => {
        setup();
        const failure = new Error('503 high demand');
        gemini.generate.mockRejectedValue(failure);
        gemini.describeGeminiError.mockReturnValue('The free AI service is busy right now.');
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(await generateCoverLetter('job-1', 'resume-1')).toEqual({
            error: 'The free AI service is busy right now.',
        });
        expect(gemini.describeGeminiError).toHaveBeenCalledWith(failure);
        log.mockRestore();
    });
});
