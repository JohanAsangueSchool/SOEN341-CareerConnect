import { describe, expect, it } from 'vitest';

import {
    addFavoriteCandidate,
    getSavedJobs,
    isJobSaved,
    removeFavoriteCandidate,
    saveJob,
    searchCandidates,
    unsaveJob,
} from '@/lib/supabase/apis';

import { mockSupabase } from './supabase_mock';

// US-11 saved jobs and US-14 / US-15 candidate search and favorites. Row
// security decides whose rows these see, so the wrappers only shape queries.

describe('saved jobs', () => {
    it('isJobSaved is true when the Worker has a saved row for the posting', async () => {
        const { client, callsOn } = mockSupabase({
            tables: { saved_jobs: { data: { job_id: 'job-1' } } },
        });

        const result = await isJobSaved(client, 'job-1');

        expect(result).toEqual({ data: true, error: null, status: 200 });
        expect(callsOn('saved_jobs')).toEqual([
            ['select', 'job_id'],
            ['eq', 'job_id', 'job-1'],
            ['maybeSingle'],
        ]);
    });

    it('isJobSaved is false when there is no saved row', async () => {
        const { client } = mockSupabase({ tables: { saved_jobs: { data: null } } });

        expect((await isJobSaved(client, 'job-1')).data).toBe(false);
    });

    it('isJobSaved passes on an error and reports the posting as not saved', async () => {
        const error = { message: 'offline' };
        const { client } = mockSupabase({ tables: { saved_jobs: { error } } });

        expect(await isJobSaved(client, 'job-1')).toEqual({ data: false, error, status: 400 });
    });

    it('saveJob inserts only the posting; the database fills in the Worker', async () => {
        const { client, callsOn } = mockSupabase({ tables: { saved_jobs: { status: 201 } } });

        expect(await saveJob(client, 'job-1')).toEqual({ error: null, status: 201 });
        expect(callsOn('saved_jobs')).toEqual([['insert', { job_id: 'job-1' }]]);
    });

    it('saveJob passes on a duplicate error so the page can treat it as saved', async () => {
        const error = { message: 'duplicate key', code: '23505' };
        const { client } = mockSupabase({ tables: { saved_jobs: { error, status: 409 } } });

        expect(await saveJob(client, 'job-1')).toEqual({ error, status: 409 });
    });

    it('unsaveJob deletes the row for that posting only', async () => {
        const { client, callsOn } = mockSupabase({ tables: { saved_jobs: { status: 204 } } });

        expect(await unsaveJob(client, 'job-1')).toEqual({ error: null, status: 204 });
        expect(callsOn('saved_jobs')).toEqual([['delete'], ['eq', 'job_id', 'job-1']]);
    });

    it('getSavedJobs lists saved postings with their job details, newest first', async () => {
        const rows = [
            { job_id: 'job-2', created_at: '2026-11-29', jobs: { id: 'job-2', title: 'Dev' } },
        ];
        const { client, callsOn } = mockSupabase({ tables: { saved_jobs: { data: rows } } });

        const result = await getSavedJobs(client);

        expect(result.data).toEqual(rows);
        const [select, order] = callsOn('saved_jobs');
        expect(select[0]).toBe('select');
        for (const field of ['job_id', 'created_at', 'jobs (', 'title', 'company', 'status']) {
            expect(select[1]).toContain(field);
        }
        expect(order).toEqual(['order', 'created_at', { ascending: false }]);
    });
});

describe('candidate search', () => {
    const candidate = {
        id: 'w-1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.test',
        phone: '514-555-0100',
        postal_code: 'H3G 1M8',
        avatar_url: null,
        skills: ['TypeScript'],
        is_favorite: false,
    };

    it('calls the search_candidates function with the search text, over all Workers', async () => {
        const { client, raw } = mockSupabase({ rpc: { search_candidates: { data: [candidate] } } });

        const result = await searchCandidates(client, 'love');

        expect(raw.rpc).toHaveBeenCalledWith('search_candidates', {
            search: 'love',
            only_favorites: false,
        });
        expect(result).toEqual({ data: [candidate], error: null, status: 200 });
    });

    it('can limit the search to the Recruiter favorites', async () => {
        const { client, raw } = mockSupabase({ rpc: { search_candidates: { data: [] } } });

        await searchCandidates(client, '', true);

        expect(raw.rpc).toHaveBeenCalledWith('search_candidates', {
            search: '',
            only_favorites: true,
        });
    });

    it('passes on an error with no results', async () => {
        const error = { message: 'Only Recruiters can search candidates' };
        const { client } = mockSupabase({ rpc: { search_candidates: { error, status: 403 } } });

        expect(await searchCandidates(client, 'x')).toEqual({ data: null, error, status: 403 });
    });
});

describe('favorite candidates', () => {
    it('addFavoriteCandidate inserts only the candidate; the database fills in the Recruiter', async () => {
        const { client, callsOn } = mockSupabase({
            tables: { favorite_candidates: { status: 201 } },
        });

        expect(await addFavoriteCandidate(client, 'w-1')).toEqual({ error: null, status: 201 });
        expect(callsOn('favorite_candidates')).toEqual([['insert', { candidate_id: 'w-1' }]]);
    });

    it('removeFavoriteCandidate deletes that candidate only', async () => {
        const { client, callsOn } = mockSupabase({
            tables: { favorite_candidates: { status: 204 } },
        });

        expect(await removeFavoriteCandidate(client, 'w-1')).toEqual({ error: null, status: 204 });
        expect(callsOn('favorite_candidates')).toEqual([['delete'], ['eq', 'candidate_id', 'w-1']]);
    });

    it('passes on errors from either change', async () => {
        const error = { message: 'denied' };
        const { client } = mockSupabase({ tables: { favorite_candidates: { error } } });

        expect((await addFavoriteCandidate(client, 'w-1')).error).toEqual(error);
        expect((await removeFavoriteCandidate(client, 'w-1')).error).toEqual(error);
    });
});
