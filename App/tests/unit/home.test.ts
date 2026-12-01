import { describe, expect, it } from 'vitest';

import {
    dailyActivity,
    daysUntil,
    deadlineLabel,
    statusBreakdown,
    summarizeApplications,
} from '@/utils/home';

describe('summarizeApplications', () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    const applications = [
        { status: 'Applied', applied_at: '2026-11-30T10:00:00.000Z' },
        { status: 'Interview', applied_at: '2026-11-23T12:00:00.000Z' },
        { status: 'Offered', applied_at: '2026-11-20T10:00:00.000Z' },
    ];

    it('summarizes totals, recent applications, and status metrics', () => {
        expect(summarizeApplications(applications, now)).toEqual({
            total: 3,
            lastWeek: 2,
            inProgress: 1,
            interviews: 1,
            offers: 1,
            responseRate: 67,
            counts: { Applied: 1, Interview: 1, Offered: 1 },
        });
    });

    it('returns zero metrics and a null response rate for no applications', () => {
        expect(summarizeApplications([], now)).toEqual({
            total: 0,
            lastWeek: 0,
            inProgress: 0,
            interviews: 0,
            offers: 0,
            responseRate: null,
            counts: {},
        });
    });
});

describe('statusBreakdown', () => {
    it('returns nonzero statuses in pipeline order with percentages', () => {
        expect(statusBreakdown({ Rejected: 1, Interview: 2, Applied: 1, Offered: 0 })).toEqual([
            { status: 'Applied', count: 1, percent: 25 },
            { status: 'Interview', count: 2, percent: 50 },
            { status: 'Rejected', count: 1, percent: 25 },
        ]);
    });

    it('returns an empty list when there are no status counts', () => {
        expect(statusBreakdown({})).toEqual([]);
    });
});

describe('daysUntil', () => {
    it('counts whole days between two dates', () => {
        expect(daysUntil('2026-12-05', '2026-11-30')).toBe(5);
        expect(daysUntil('2026-11-30', '2026-11-30')).toBe(0);
    });
});

describe('deadlineLabel', () => {
    it('says Today for a deadline today', () => {
        expect(deadlineLabel('2026-11-30', '2026-11-30')).toBe('Today');
    });

    it('says Tomorrow for a deadline the next day', () => {
        expect(deadlineLabel('2026-12-01', '2026-11-30')).toBe('Tomorrow');
    });

    it('shows the date for a later deadline', () => {
        expect(deadlineLabel('2026-12-10', '2026-11-30')).toBe('Dec 10, 2026');
    });
});

describe('dailyActivity', () => {
    it('counts applications by local day and fills missing days with zero', () => {
        const now = new Date(2026, 10, 30, 12);
        const isoAtLocalTime = (year: number, month: number, day: number) =>
            new Date(year, month, day, 9).toISOString();

        expect(
            dailyActivity(
                [
                    { applied_at: isoAtLocalTime(2026, 10, 28) },
                    { applied_at: isoAtLocalTime(2026, 10, 30) },
                    { applied_at: isoAtLocalTime(2026, 10, 30) },
                    { applied_at: isoAtLocalTime(2026, 10, 27) },
                ],
                3,
                now,
            ),
        ).toEqual([
            { date: '2026-11-28', count: 1 },
            { date: '2026-11-29', count: 0 },
            { date: '2026-11-30', count: 2 },
        ]);
    });

    it('returns zero-filled days for an empty application list', () => {
        expect(dailyActivity([], 2, new Date(2026, 10, 30, 12))).toEqual([
            { date: '2026-11-29', count: 0 },
            { date: '2026-11-30', count: 0 },
        ]);
    });
});
