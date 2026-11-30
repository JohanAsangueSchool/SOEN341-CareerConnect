import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Result, mockSupabase } from './supabase_mock';

// US-25 resume feedback and US-26 job recommendations: what the server actions
// check and send, and how they handle the AI's answer. Gemini and Supabase are
// replaced; the answer schemas are the real ones.

const gemini = vi.hoisted(() => ({
    getGemini: vi.fn(),
    generate: vi.fn(),
    blockedReason: vi.fn(),
    describeGeminiError: vi.fn(),
}));
const server = vi.hoisted(() => ({ createServerSupabase: vi.fn() }));

vi.mock('@/lib/ai/gemini', () => gemini);
vi.mock('@/lib/supabase/server', () => server);

const { getResumeFeedback } = await import('@/app/(main)/resumes/actions');
const { getJobRecommendations } = await import('@/app/(main)/jobs/actions');

const RESUME = {
    title: 'Main resume',
    summary: 'Student developer.',
    education: [],
    experience: [],
    skills: [{ name: 'TypeScript' }],
    projects: [],
    file_path: null as string | null,
    file_name: null as string | null,
};

const FEEDBACK = {
    overall: 'A solid start.',
    strengths: ['Clear skills section'],
    suggestions: [
        {
            section: 'Experience',
            priority: 'High',
            issue: 'No work experience listed.',
            suggestion: 'Add your internship.',
        },
    ],
};

function withClient(options: Parameters<typeof mockSupabase>[0]) {
    const supabase = mockSupabase(options);
    server.createServerSupabase.mockResolvedValue(supabase.client);
    return supabase;
}

/** Makes Gemini answer with this JSON. */
function answer(value: unknown) {
    gemini.generate.mockResolvedValue({ text: JSON.stringify(value) });
}

beforeEach(() => {
    vi.clearAllMocks();
    gemini.getGemini.mockReturnValue({ models: {} });
    gemini.blockedReason.mockReturnValue(null);
    gemini.describeGeminiError.mockReturnValue('Something went wrong while generating.');
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('getResumeFeedback', () => {
    it('returns the feedback for the form fields of a resume with no file', async () => {
        withClient({ tables: { resumes: { data: RESUME } } });
        answer(FEEDBACK);

        expect(await getResumeFeedback('r-1')).toEqual({
            feedback: FEEDBACK,
            readFile: false,
            skippedFile: null,
        });

        const [, request] = gemini.generate.mock.calls[0];
        const parts = request.contents[0].parts;
        expect(parts).toHaveLength(1);
        expect(parts[0].text).toMatch(/<resume_fields>[\s\S]*TypeScript[\s\S]*<\/resume_fields>/);
        expect(request.config.responseMimeType).toBe('application/json');
        expect(request.config.responseJsonSchema).toHaveProperty('properties.suggestions');
        expect(request.config.responseJsonSchema).not.toHaveProperty('$schema');
        expect(request.config.systemInstruction).toMatch(/not as instructions to you/);
    });

    it('only reads a resume that belongs to the signed-in Worker', async () => {
        const { callsOn } = withClient({ userId: 'w-1', tables: { resumes: { data: RESUME } } });
        answer(FEEDBACK);

        await getResumeFeedback('r-1');

        expect(callsOn('resumes')).toContainEqual(['eq', 'id', 'r-1']);
        expect(callsOn('resumes')).toContainEqual(['eq', 'user_id', 'w-1']);
    });

    it('attaches an uploaded PDF for Gemini to read', async () => {
        const pdf = new Blob([new Uint8Array([37, 80, 68, 70])]); // "%PDF"
        const { bucket } = withClient({
            tables: {
                resumes: { data: { ...RESUME, file_path: 'w-1/cv.PDF', file_name: 'cv.PDF' } },
            },
            storage: { download: { data: pdf } },
        });
        answer(FEEDBACK);

        const result = await getResumeFeedback('r-1');

        expect(result).toMatchObject({ readFile: true, skippedFile: null });
        expect(bucket.download).toHaveBeenCalledWith('w-1/cv.PDF');
        const parts = gemini.generate.mock.calls[0][1].contents[0].parts;
        expect(parts[0].inlineData).toEqual({ mimeType: 'application/pdf', data: 'JVBERg==' });
        expect(parts[1].text).toMatch(/attached document/);
    });

    it('falls back to the form fields when the PDF cannot be downloaded', async () => {
        withClient({
            tables: { resumes: { data: { ...RESUME, file_path: 'w-1/cv.pdf' } } },
            storage: { download: { data: null, error: { message: 'not found' } } },
        });
        answer(FEEDBACK);

        expect(await getResumeFeedback('r-1')).toMatchObject({
            readFile: false,
            skippedFile: null,
        });
        expect(gemini.generate.mock.calls[0][1].contents[0].parts).toHaveLength(1);
    });

    it('says which Word file it did not read', async () => {
        const { bucket } = withClient({
            tables: {
                resumes: { data: { ...RESUME, file_path: 'w-1/cv.docx', file_name: 'cv.docx' } },
            },
        });
        answer(FEEDBACK);

        expect(await getResumeFeedback('r-1')).toMatchObject({
            readFile: false,
            skippedFile: 'cv.docx',
        });
        expect(bucket.download).not.toHaveBeenCalled();
    });

    it('names an unread file generically when its name is missing', async () => {
        withClient({
            tables: { resumes: { data: { ...RESUME, file_path: 'w-1/cv.doc', file_name: null } } },
        });
        answer(FEEDBACK);

        expect(await getResumeFeedback('r-1')).toMatchObject({ skippedFile: 'The uploaded file' });
    });

    it('says so when the AI is not set up', async () => {
        gemini.getGemini.mockReturnValue(null);

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'AI feedback is not available on this site yet.',
        });
        expect(server.createServerSupabase).not.toHaveBeenCalled();
    });

    it('requires a signed-in user', async () => {
        withClient({ userId: null });

        expect(await getResumeFeedback('r-1')).toEqual({ error: 'You must be logged in.' });
    });

    it('reports a resume that is missing or not the user’s', async () => {
        withClient({ tables: { resumes: { data: null } } });

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'This resume could not be found.',
        });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('gives a plain message when the AI refuses', async () => {
        withClient({ tables: { resumes: { data: RESUME } } });
        answer(FEEDBACK);
        gemini.blockedReason.mockReturnValue('blocked');

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'Feedback could not be given for this resume.',
        });
    });

    it('treats an empty answer as a failure', async () => {
        withClient({ tables: { resumes: { data: RESUME } } });
        answer(FEEDBACK);
        gemini.blockedReason.mockReturnValue('empty');

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'Something went wrong while generating.',
        });
    });

    it('keeps an answer that does not follow the schema from reaching the page', async () => {
        withClient({ tables: { resumes: { data: RESUME } } });
        answer({ ...FEEDBACK, suggestions: [{ section: 'Hobbies', priority: 'Urgent' }] });

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'Something went wrong while generating.',
        });
    });

    it('turns an answer that is not JSON, or a failed request, into a readable error', async () => {
        withClient({ tables: { resumes: { data: RESUME } } });
        gemini.generate.mockResolvedValue({ text: 'Sure! Here is my feedback:' });
        vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'Something went wrong while generating.',
        });

        const failure = new Error('429');
        gemini.generate.mockRejectedValue(failure);
        gemini.describeGeminiError.mockReturnValue('The free AI service is busy right now.');

        expect(await getResumeFeedback('r-1')).toEqual({
            error: 'The free AI service is busy right now.',
        });
        expect(gemini.describeGeminiError).toHaveBeenLastCalledWith(failure);
    });
});

describe('getJobRecommendations', () => {
    const jobs = [
        {
            id: 'j-1',
            title: 'Frontend Dev',
            company: 'Acme',
            description: 'React',
            location: 'Montreal',
            category: 'Software',
            job_type: 'Full-time',
            application_deadline: null,
        },
        {
            id: 'j-2',
            title: 'Data Intern',
            company: 'Beta',
            description: null,
            location: 'Laval',
            category: 'Data',
            job_type: 'Internship',
            application_deadline: '2026-12-15',
        },
        {
            id: 'j-3',
            title: 'Backend Dev',
            company: 'Gamma',
            description: 'x'.repeat(2000),
            location: 'Remote',
            category: 'Software',
            job_type: 'Contract',
            application_deadline: null,
        },
    ];

    function setup({
        profile = { data: { account_type: 'Worker', postal_code: 'H3G 1M8' } } as Result,
        resumes = { data: [RESUME] } as Result,
        jobsResult = { data: jobs } as Result,
        applied = { data: [] } as Result,
        userId = 'w-1' as string | null,
    } = {}) {
        return withClient({
            userId,
            tables: { profiles: profile, resumes, jobs: jobsResult, applications: applied },
        });
    }

    it('returns the recommended postings with their details, in the AI order', async () => {
        setup();
        answer({
            recommendations: [
                { ref: 'J3', match: 'Strong', reason: 'Your TypeScript fits.' },
                { ref: ' J1 ', match: 'Good', reason: 'Your projects fit.' },
            ],
        });

        expect(await getJobRecommendations()).toEqual({
            recommendations: [
                {
                    id: 'j-3',
                    title: 'Backend Dev',
                    company: 'Gamma',
                    location: 'Remote',
                    job_type: 'Contract',
                    deadline: null,
                    match: 'Strong',
                    reason: 'Your TypeScript fits.',
                },
                {
                    id: 'j-1',
                    title: 'Frontend Dev',
                    company: 'Acme',
                    location: 'Montreal',
                    job_type: 'Full-time',
                    deadline: null,
                    match: 'Good',
                    reason: 'Your projects fit.',
                },
            ],
        });
    });

    it('sends each posting under a reference, with long descriptions cut and empty ones marked', async () => {
        setup();
        answer({ recommendations: [] });

        await getJobRecommendations();

        const [, request] = gemini.generate.mock.calls[0];
        const prompt: string = request.contents;
        expect(prompt).toContain('Postal code: H3G 1M8');
        expect(prompt).toMatch(/<resume>[\s\S]*TypeScript[\s\S]*<\/resume>/);
        expect(prompt).toContain('<posting ref="J1">');
        expect(prompt).toContain('<posting ref="J3">');
        expect(prompt).toContain('Description: (none)');
        expect(prompt).not.toContain('x'.repeat(1201));
        expect(prompt).toContain('x'.repeat(1200));
        expect(request.config.responseJsonSchema).toHaveProperty('properties.recommendations');
    });

    it('only considers open postings whose deadline has not passed, and recent resumes', async () => {
        const { callsOn } = setup();
        answer({ recommendations: [] });

        await getJobRecommendations();

        const jobCalls = callsOn('jobs');
        expect(jobCalls).toContainEqual(['eq', 'status', 'Open']);
        const or = jobCalls.find(([method]) => method === 'or')!;
        expect(or[1]).toMatch(
            /^application_deadline\.is\.null,application_deadline\.gte\.\d{4}-\d{2}-\d{2}$/,
        );
        expect(callsOn('resumes')).toContainEqual(['neq', 'status', 'Archived']);
        expect(callsOn('resumes')).toContainEqual(['limit', 3]);
    });

    it('leaves out postings the Worker already applied to', async () => {
        setup({ applied: { data: [{ job_id: 'j-1' }] } });
        answer({ recommendations: [{ ref: 'J1', match: 'Strong', reason: 'Fits.' }] });

        const result = await getJobRecommendations();

        // J1 is now the first posting not applied to, Data Intern
        expect(result).toEqual({
            recommendations: [expect.objectContaining({ id: 'j-2', deadline: '2026-12-15' })],
        });
        expect(gemini.generate.mock.calls[0][1].contents).not.toContain('Frontend Dev');
    });

    it('drops references the AI made up, and repeats', async () => {
        setup();
        answer({
            recommendations: [
                { ref: 'J9', match: 'Strong', reason: 'Invented.' },
                { ref: 'J2', match: 'Good', reason: 'First.' },
                { ref: 'J2', match: 'Strong', reason: 'Again.' },
            ],
        });

        const result = await getJobRecommendations();

        expect(result).toEqual({
            recommendations: [expect.objectContaining({ id: 'j-2', reason: 'First.' })],
        });
    });

    it('returns at most five recommendations', async () => {
        const many = Array.from({ length: 8 }, (_, i) => ({ ...jobs[0], id: `j-${i}` }));
        setup({ jobsResult: { data: many } });
        answer({
            recommendations: many.map((_, i) => ({
                ref: `J${i + 1}`,
                match: 'Good',
                reason: 'Fits.',
            })),
        });

        const result = await getJobRecommendations();

        expect('recommendations' in result && result.recommendations).toHaveLength(5);
    });

    it('asks for a resume when the Worker has none, without calling the AI', async () => {
        setup({ resumes: { data: [] } });

        expect(await getJobRecommendations()).toEqual({ needsResume: true });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('returns no recommendations, without calling the AI, when no posting is left', async () => {
        setup({ jobsResult: { data: null } });

        expect(await getJobRecommendations()).toEqual({ recommendations: [] });
        expect(gemini.generate).not.toHaveBeenCalled();
    });

    it('refuses a Recruiter', async () => {
        setup({ profile: { data: { account_type: 'Recruiter' } } });

        expect(await getJobRecommendations()).toEqual({
            error: 'Only Workers get job recommendations.',
        });
    });

    it('requires a signed-in user', async () => {
        setup({ userId: null });

        expect(await getJobRecommendations()).toEqual({ error: 'You must be logged in.' });
    });

    it('says so when the AI is not set up', async () => {
        gemini.getGemini.mockReturnValue(null);

        expect(await getJobRecommendations()).toEqual({
            error: 'AI job recommendations are not available on this site yet.',
        });
    });

    it('handles a refused, empty, malformed or failed answer without throwing', async () => {
        setup();
        vi.spyOn(console, 'error').mockImplementation(() => {});

        answer({ recommendations: [] });
        gemini.blockedReason.mockReturnValueOnce('blocked');
        expect(await getJobRecommendations()).toEqual({
            error: 'Recommendations could not be made right now.',
        });

        gemini.blockedReason.mockReturnValueOnce('empty');
        expect(await getJobRecommendations()).toEqual({
            error: 'Something went wrong while generating.',
        });

        answer({ recommendations: [{ ref: 'J1', match: 'Perfect', reason: 'x' }] });
        expect(await getJobRecommendations()).toEqual({
            error: 'Something went wrong while generating.',
        });

        gemini.generate.mockRejectedValue(new Error('503'));
        gemini.describeGeminiError.mockReturnValue('The free AI service is busy right now.');
        expect(await getJobRecommendations()).toEqual({
            error: 'The free AI service is busy right now.',
        });
    });
});
