import { afterEach, describe, expect, it, vi } from 'vitest';

import { applicationStatusColorPalette } from '@/utils/applications';
import {
    AccountTypeEnum,
    ApplicationStatusEnum,
    ApplicationStatusEnumValues,
    JobStatusEnum,
    JobStatusEnumValues,
    JobTypeEnum,
    JobTypeEnumValues,
    ResumeStatusEnum,
} from '@/utils/enums';
import { validRequestStatus } from '@/utils/function';
import {
    formatDeadline,
    formatSalary,
    isPastDeadline,
    jobStatusColorPalette,
    jobTypeColorPalette,
    today,
} from '@/utils/jobs';

describe('validRequestStatus', () => {
    it.each([200, 201, 204, 299])('accepts %i', (status) => {
        expect(validRequestStatus(status)).toBe(true);
    });

    it.each([0, 199, 300, 304, 400, 401, 404, 409, 500])('refuses %i', (status) => {
        expect(validRequestStatus(status)).toBe(false);
    });
});

describe('formatSalary', () => {
    it('says when no salary is given', () => {
        expect(formatSalary(null, null)).toBe('Salary not specified');
    });

    it('shows a yearly range with thousands separators', () => {
        expect(formatSalary(55000, 70000)).toBe('$55,000–$70,000/year');
    });

    it('shows small amounts as hourly rates', () => {
        expect(formatSalary(18, 22)).toBe('$18–$22/hour');
    });

    it('decides hourly or yearly from the maximum when there is one', () => {
        expect(formatSalary(500, 1500)).toBe('$500–$1,500/year');
    });

    it('shows only a minimum or only a maximum on its own', () => {
        expect(formatSalary(60000, null)).toBe('$60,000/year');
        expect(formatSalary(null, 25)).toBe('$25/hour');
    });

    it('treats 1000 as a yearly amount and 999 as hourly', () => {
        expect(formatSalary(1000, null)).toBe('$1,000/year');
        expect(formatSalary(999, null)).toBe('$999/hour');
    });

    it('shows a salary of zero instead of treating it as missing', () => {
        expect(formatSalary(0, null)).toBe('$0/hour');
    });
});

describe('formatDeadline', () => {
    it('formats a date as month, day and year', () => {
        expect(formatDeadline('2026-11-20')).toBe('Nov 20, 2026');
    });

    it('keeps the same day whatever the time zone, at the start of a year', () => {
        expect(formatDeadline('2027-01-01')).toBe('Jan 1, 2027');
    });
});

describe('today and isPastDeadline', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('today is the current date as YYYY-MM-DD', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 10, 30, 15, 0));

        expect(today()).toBe('2026-11-30');
    });

    it('today uses the local date late in the evening', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 10, 30, 23, 59));

        expect(today()).toBe('2026-11-30');
    });

    it('a posting with no deadline is never past it', () => {
        expect(isPastDeadline(null)).toBe(false);
    });

    it('the deadline day itself still accepts applications', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 10, 30, 12, 0));

        expect(isPastDeadline('2026-11-30')).toBe(false);
        expect(isPastDeadline('2026-12-01')).toBe(false);
        expect(isPastDeadline('2026-11-29')).toBe(true);
    });
});

describe('colour palettes', () => {
    it('every job type has a colour', () => {
        for (const type of JobTypeEnumValues) expect(jobTypeColorPalette[type]).toBeTruthy();
    });

    it('every job status has a colour', () => {
        for (const status of JobStatusEnumValues)
            expect(jobStatusColorPalette[status]).toBeTruthy();
    });

    it('every application status has a colour, and Offered and Rejected differ', () => {
        for (const status of ApplicationStatusEnumValues) {
            expect(applicationStatusColorPalette[status]).toBeTruthy();
        }
        expect(applicationStatusColorPalette.Offered).not.toBe(
            applicationStatusColorPalette.Rejected,
        );
    });
});

describe('enums', () => {
    it.each([
        [AccountTypeEnum, 'Worker', 'Admin', 'Invalid account type.'],
        [ResumeStatusEnum, 'Draft', 'Public', 'Invalid resume status.'],
        [JobTypeEnum, 'Internship', 'Volunteer', 'Invalid job type.'],
        [JobStatusEnum, 'Open', 'Deleted', 'Invalid job status.'],
        [ApplicationStatusEnum, 'Under Review', 'Hired', 'Invalid application status.'],
    ] as const)(
        'accepts a listed value and explains a wrong one',
        (schema, valid, invalid, message) => {
            expect(schema.parse(valid)).toBe(valid);
            const result = schema.safeParse(invalid);
            expect(result.success).toBe(false);
            expect(result.error?.issues[0].message).toBe(message);
        },
    );

    it('the application statuses follow the agreed order', () => {
        expect(ApplicationStatusEnumValues).toEqual([
            'Applied',
            'Under Review',
            'Interview',
            'Offered',
            'Rejected',
        ]);
    });
});
