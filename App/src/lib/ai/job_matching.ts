// The shape of the AI job recommendations: Gemini must answer in this schema,
// and the Jobs page renders it.
import * as z from 'zod';

export const MATCH_LEVELS = ['Strong', 'Good'] as const;

/** How many recommendations Gemini may return. */
export const MAX_RECOMMENDATIONS = 5;

export const MatchSchema = z.object({
    recommendations: z
        .array(
            z.object({
                ref: z.string().describe('The reference of the posting, such as "J3".'),
                match: z.enum(MATCH_LEVELS),
                reason: z
                    .string()
                    .describe(
                        'One or two sentences, addressed to the job seeker, naming what in their resume or profile fits this posting.',
                    ),
            }),
        )
        .describe(
            `At most ${MAX_RECOMMENDATIONS} of the best-fitting postings, best first. Empty when none fits.`,
        ),
});

export type JobMatch = z.infer<typeof MatchSchema>['recommendations'][number];

/**
 * The hallucination guard for job matching: keeps only matches whose
 * reference is one of the postings sent to Gemini (`byRef`), drops repeats,
 * and keeps at most MAX_RECOMMENDATIONS, in Gemini's order. A made-up or
 * repeated posting can never reach the page.
 */
export function pickRecommendations<Job extends { id: string }>(
    matches: JobMatch[],
    byRef: Map<string, Job>,
) {
    const seen = new Set<string>();
    const picked: (JobMatch & { job: Job })[] = [];

    for (const match of matches) {
        const job = byRef.get(match.ref.trim());
        if (!job || seen.has(job.id)) continue;
        seen.add(job.id);
        picked.push({ ...match, job });
    }

    return picked.slice(0, MAX_RECOMMENDATIONS);
}
