// Unit tests for the parts of the AI features that do not depend on what Gemini
// says: model fallback, failure handling, schema checks and the job matching
// hallucination guard. See Documentation/AI_Features.md, "Validation".
import { ApiError, type GenerateContentResponse, type GoogleGenAI } from '@google/genai';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { blockedReason, describeGeminiError, generate, getGemini } from '@/lib/ai/gemini';
import { MAX_RECOMMENDATIONS, MatchSchema, pickRecommendations } from '@/lib/ai/job_matching';
import { FeedbackSchema } from '@/lib/ai/resume_feedback';

/** A Gemini client whose generateContent answers with each item in turn (an Error is thrown). */
function fakeGemini(...answers: (Partial<GenerateContentResponse> | Error)[]) {
    const generateContent = vi.fn(async () => {
        const answer = answers.shift();
        if (answer instanceof Error) throw answer;
        return answer as GenerateContentResponse;
    });
    return { client: { models: { generateContent } } as unknown as GoogleGenAI, generateContent };
}

/** A response as the SDK gives it; `text` is a getter on the real class. */
function response(fields: {
    text?: string;
    finishReason?: string;
    blockReason?: string;
}): GenerateContentResponse {
    return {
        text: fields.text,
        candidates: [{ finishReason: fields.finishReason ?? 'STOP' }],
        promptFeedback: fields.blockReason ? { blockReason: fields.blockReason } : undefined,
    } as unknown as GenerateContentResponse;
}

const busy = () => new ApiError({ message: 'high demand', status: 503 });
const rateLimited = () => new ApiError({ message: 'quota', status: 429 });

describe('getGemini', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('returns null when GEMINI_API_KEY is not set, so features say AI is unavailable', () => {
        vi.stubEnv('GEMINI_API_KEY', '');
        expect(getGemini()).toBeNull();
    });
});

describe('generate', () => {
    it('answers with the first model when it responds', async () => {
        const answer = response({ text: 'ok' });
        const { client, generateContent } = fakeGemini(answer);

        await expect(generate(client, { contents: 'hi' })).resolves.toBe(answer);
        expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('passes the request to the next model when one is busy, rate-limited or slow', async () => {
        const answer = response({ text: 'ok' });
        const timeout = Object.assign(new Error('The operation was aborted'), {
            name: 'AbortError',
        });
        const { client, generateContent } = fakeGemini(busy(), timeout, answer);
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(generate(client, { contents: 'hi' })).resolves.toBe(answer);

        const models = generateContent.mock.calls.map(
            (call) => (call as unknown as [{ model: string }])[0].model,
        );
        expect(models).toHaveLength(3);
        expect(new Set(models).size).toBe(3);
    });

    it('sends one attempt per model with a time limit, and keeps the caller’s config', async () => {
        const { client, generateContent } = fakeGemini(response({ text: 'ok' }));

        await generate(client, {
            contents: 'hi',
            config: { systemInstruction: 'rules', responseMimeType: 'application/json' },
        });

        const [{ config }] = generateContent.mock.calls[0] as unknown as [
            { config: Record<string, unknown> },
        ];
        expect(config).toMatchObject({
            systemInstruction: 'rules',
            responseMimeType: 'application/json',
            httpOptions: { retryOptions: { attempts: 1 } },
        });
        expect((config.httpOptions as { timeout: number }).timeout).toBeGreaterThan(0);
    });

    it('throws the last error when every model is busy', async () => {
        const { client } = fakeGemini(busy(), rateLimited(), busy());
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(generate(client, { contents: 'hi' })).rejects.toMatchObject({ status: 503 });
    });

    it('does not try other models when the request itself is wrong', async () => {
        const badKey = new ApiError({ message: 'API key not valid', status: 400 });
        const { client, generateContent } = fakeGemini(badKey);

        await expect(generate(client, { contents: 'hi' })).rejects.toBe(badKey);
        expect(generateContent).toHaveBeenCalledTimes(1);
    });
});

describe('blockedReason', () => {
    it('accepts a finished answer with text', () => {
        expect(blockedReason(response({ text: '{"a":1}' }))).toBeNull();
        expect(blockedReason(response({ text: 'cut', finishReason: 'MAX_TOKENS' }))).toBeNull();
    });

    it('reports a prompt or answer blocked for safety', () => {
        expect(blockedReason(response({ blockReason: 'SAFETY' }))).toBe('blocked');
        expect(blockedReason(response({ text: 'x', finishReason: 'SAFETY' }))).toBe('blocked');
        expect(blockedReason(response({ text: 'x', finishReason: 'RECITATION' }))).toBe('blocked');
    });

    it('reports an empty answer', () => {
        expect(blockedReason(response({}))).toBe('empty');
        expect(blockedReason(response({ text: '   ' }))).toBe('empty');
    });
});

describe('describeGeminiError', () => {
    it('asks the user to try again later when the service is busy', () => {
        expect(describeGeminiError(busy())).toMatch(/busy right now/);
        expect(describeGeminiError(rateLimited())).toMatch(/busy right now/);
        expect(describeGeminiError(new Error('Request timed out'))).toMatch(/busy right now/);
    });

    it('points to the administrator when the key is wrong', () => {
        for (const status of [401, 403]) {
            expect(describeGeminiError(new ApiError({ message: 'denied', status }))).toMatch(
                /not set up correctly/,
            );
        }
        expect(
            describeGeminiError(new ApiError({ message: 'API key not valid', status: 400 })),
        ).toMatch(/not set up correctly/);
    });

    it('gives a generic message for anything else, never the raw error', () => {
        const message = describeGeminiError(new SyntaxError('Unexpected token < in JSON'));
        expect(message).toBe('Something went wrong while generating. Please try again.');
        expect(describeGeminiError(null)).toBe(message);
    });
});

describe('FeedbackSchema', () => {
    const valid = {
        overall: 'A thin resume.',
        strengths: [],
        suggestions: [
            { section: 'Skills', priority: 'High', issue: 'No skills.', suggestion: 'Add some.' },
        ],
    };

    it('accepts feedback in the expected shape', () => {
        expect(FeedbackSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
        [
            'an unknown priority',
            { ...valid, suggestions: [{ ...valid.suggestions[0], priority: 'Urgent' }] },
        ],
        [
            'an unknown section',
            { ...valid, suggestions: [{ ...valid.suggestions[0], section: 'Hobbies' }] },
        ],
        ['missing suggestions', { overall: 'x', strengths: [] }],
        ['free text instead of JSON fields', 'Your resume is great!'],
    ])('rejects %s, so it never reaches the page', (_, value) => {
        expect(FeedbackSchema.safeParse(value).success).toBe(false);
    });
});

describe('MatchSchema', () => {
    it('accepts Strong and Good matches', () => {
        const value = { recommendations: [{ ref: 'J1', match: 'Strong', reason: 'Your React.' }] };
        expect(MatchSchema.safeParse(value).success).toBe(true);
    });

    it('rejects a match level the page does not know', () => {
        const value = { recommendations: [{ ref: 'J1', match: 'Perfect', reason: 'x' }] };
        expect(MatchSchema.safeParse(value).success).toBe(false);
    });
});

describe('pickRecommendations (hallucination guard)', () => {
    const byRef = new Map([
        ['J1', { id: 'job-1' }],
        ['J2', { id: 'job-2' }],
        ['J3', { id: 'job-3' }],
    ]);
    const match = (ref: string) => ({ ref, match: 'Good' as const, reason: `Fits ${ref}` });

    it('maps each reference back to the posting that was sent', () => {
        const picked = pickRecommendations([match('J2'), match('J1')], byRef);

        expect(picked.map((p) => p.job.id)).toEqual(['job-2', 'job-1']);
        expect(picked[0]).toMatchObject({ ref: 'J2', match: 'Good', reason: 'Fits J2' });
    });

    it('drops references that were never sent, so no made-up posting is shown', () => {
        const picked = pickRecommendations([match('J9'), match('job-1'), match('J3')], byRef);

        expect(picked.map((p) => p.job.id)).toEqual(['job-3']);
    });

    it('drops repeats and tolerates spaces around a reference', () => {
        const picked = pickRecommendations([match(' J1 '), match('J1'), match('J2')], byRef);

        expect(picked.map((p) => p.job.id)).toEqual(['job-1', 'job-2']);
    });

    it(`keeps at most ${MAX_RECOMMENDATIONS}`, () => {
        const many = new Map(
            Array.from({ length: 8 }, (_, i) => [`J${i + 1}`, { id: `job-${i + 1}` }]),
        );
        const picked = pickRecommendations(
            [...many.keys()].map((ref) => match(ref)),
            many,
        );

        expect(picked).toHaveLength(MAX_RECOMMENDATIONS);
    });

    it('returns nothing when Gemini finds no match', () => {
        expect(pickRecommendations([], byRef)).toEqual([]);
    });
});
