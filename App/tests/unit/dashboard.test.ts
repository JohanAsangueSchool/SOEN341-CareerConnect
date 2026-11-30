import { describe, expect, it } from 'vitest';

import {
    applicantName,
    countByStatus,
    filterApplications,
    filterPostings,
    formatMonthRange,
    groupByJob,
    safeWebUrl,
} from '@/utils/dashboard';

// A fixed "now" keeps the date range tests independent of when they run
const NOW = new Date('2026-11-30T12:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;

function hoursAgo(hours: number) {
    return new Date(NOW.getTime() - hours * HOUR_MS).toISOString();
}

const applications = [
    { id: 'a', job_id: 'job-1', status: 'Applied', applied_at: hoursAgo(2) },
    { id: 'b', job_id: 'job-1', status: 'Interview', applied_at: hoursAgo(3 * 24) },
    { id: 'c', job_id: 'job-2', status: 'Applied', applied_at: hoursAgo(10 * 24) },
    { id: 'd', job_id: 'job-2', status: 'Rejected', applied_at: hoursAgo(60 * 24) },
];

function ids(list: { id: string }[]) {
    return list.map(({ id }) => id);
}

describe('filterApplications', () => {
    it('returns every application, newest first, with no filters', () => {
        expect(ids(filterApplications(applications, {}, NOW))).toEqual(['a', 'b', 'c', 'd']);
    });

    it('keeps only applications with the chosen status', () => {
        expect(ids(filterApplications(applications, { status: 'Applied' }, NOW))).toEqual([
            'a',
            'c',
        ]);
    });

    it('treats an empty status as no status filter', () => {
        expect(filterApplications(applications, { status: '' }, NOW)).toHaveLength(4);
    });

    it('returns nothing when no application has the chosen status', () => {
        expect(filterApplications(applications, { status: 'Offered' }, NOW)).toEqual([]);
    });

    it.each([
        ['1d', ['a']],
        ['7d', ['a', 'b']],
        ['30d', ['a', 'b', 'c']],
        ['all', ['a', 'b', 'c', 'd']],
    ] as const)('keeps applications submitted within %s', (dateRange, expected) => {
        expect(ids(filterApplications(applications, { dateRange }, NOW))).toEqual(expected);
    });

    it('includes an application submitted exactly at the start of the range', () => {
        const edge = [{ id: 'edge', status: 'Applied', applied_at: hoursAgo(24) }];

        expect(filterApplications(edge, { dateRange: '1d' }, NOW)).toHaveLength(1);
    });

    it('excludes an application submitted just before the range', () => {
        const justOutside = [
            {
                id: 'old',
                status: 'Applied',
                applied_at: new Date(NOW.getTime() - 24 * HOUR_MS - 1).toISOString(),
            },
        ];

        expect(filterApplications(justOutside, { dateRange: '1d' }, NOW)).toEqual([]);
    });

    it('sorts oldest first when asked', () => {
        expect(ids(filterApplications(applications, { sort: 'oldest' }, NOW))).toEqual([
            'd',
            'c',
            'b',
            'a',
        ]);
    });

    it('combines the status and date filters', () => {
        const result = filterApplications(
            applications,
            { status: 'Applied', dateRange: '7d' },
            NOW,
        );

        expect(ids(result)).toEqual(['a']);
    });

    it('does not reorder the array it was given', () => {
        const input = [...applications].reverse();
        const before = ids(input);

        filterApplications(input, {}, NOW);

        expect(ids(input)).toEqual(before);
    });

    it('returns an empty list for no applications', () => {
        expect(filterApplications([], { status: 'Applied', dateRange: '7d' }, NOW)).toEqual([]);
    });
});

describe('groupByJob', () => {
    it('groups applications under the posting they were submitted to', () => {
        const groups = groupByJob(applications);

        expect([...groups.keys()]).toEqual(['job-1', 'job-2']);
        expect(ids(groups.get('job-1') ?? [])).toEqual(['a', 'b']);
        expect(ids(groups.get('job-2') ?? [])).toEqual(['c', 'd']);
    });

    it('returns an empty map for no applications', () => {
        expect(groupByJob([]).size).toBe(0);
    });
});

describe('countByStatus', () => {
    it('counts the applications in each status', () => {
        expect(countByStatus(applications)).toEqual({ Applied: 2, Interview: 1, Rejected: 1 });
    });

    it('leaves out statuses with no applications', () => {
        expect(countByStatus(applications)).not.toHaveProperty('Offered');
    });

    it('returns an empty object for no applications', () => {
        expect(countByStatus([])).toEqual({});
    });
});

describe('filterPostings', () => {
    const jobs = [
        { id: 'open', status: 'Open' },
        { id: 'draft', status: 'Draft' },
        { id: 'closed', status: 'Closed' },
        { id: 'archived', status: 'Archived' },
    ];

    it('hides archived postings from the active view', () => {
        expect(ids(filterPostings(jobs, 'active'))).toEqual(['open', 'draft', 'closed']);
    });

    it('shows only archived postings in the archived view', () => {
        expect(ids(filterPostings(jobs, 'archived'))).toEqual(['archived']);
    });

    it('shows every posting in the all view', () => {
        expect(filterPostings(jobs, 'all')).toEqual(jobs);
    });
});

describe('applicantName', () => {
    it('joins the first and last name', () => {
        expect(applicantName({ first_name: 'Ada', last_name: 'Lovelace' })).toBe('Ada Lovelace');
    });

    it('trims stray spaces and skips an empty part', () => {
        expect(applicantName({ first_name: ' Ada ', last_name: '' })).toBe('Ada');
    });

    it('falls back when the profile could not be read', () => {
        expect(applicantName(null)).toBe('Unknown applicant');
        expect(applicantName({ first_name: '', last_name: ' ' })).toBe('Unknown applicant');
    });
});

describe('formatMonthRange', () => {
    it('formats a start and end month', () => {
        expect(formatMonthRange('2024-01-01T00:00:00.000Z', '2025-06-01T00:00:00.000Z')).toBe(
            'Jan 2024 – Jun 2025',
        );
    });

    it('reads months in UTC so they do not shift to the previous month', () => {
        // Midnight UTC on Jan 1 is still Dec 31 in Montreal
        expect(formatMonthRange('2024-01-01T00:00:00.000Z', null)).toMatch(/^Jan 2024/);
    });

    it('shows Present when there is no end month', () => {
        expect(formatMonthRange('2024-01-01T00:00:00.000Z')).toBe('Jan 2024 – Present');
        expect(formatMonthRange('2024-01-01T00:00:00.000Z', 'not a date')).toBe(
            'Jan 2024 – Present',
        );
    });

    it('returns an empty string without a valid start month', () => {
        expect(formatMonthRange(undefined)).toBe('');
        expect(formatMonthRange('not a date', '2025-06-01T00:00:00.000Z')).toBe('');
    });
});

describe('safeWebUrl', () => {
    it.each(['https://github.com/ada/engine', 'http://example.com/'])('keeps %s', (url) => {
        expect(safeWebUrl(url)).toBe(url);
    });

    it.each([
        'javascript:alert(1)',
        'JAVASCRIPT:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'mailto:ada@example.com',
        'not a url',
        '',
        null,
    ])('drops %s', (url) => {
        expect(safeWebUrl(url)).toBeNull();
    });
});
