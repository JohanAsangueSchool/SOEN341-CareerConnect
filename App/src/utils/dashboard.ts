// Pure helpers for the recruiter dashboard, kept free of React and Supabase so they can be unit tested

export const DateRangeValues = ['all', '1d', '7d', '30d'] as const;

export type DateRange = (typeof DateRangeValues)[number];

export const dateRangeLabels: Record<DateRange, string> = {
    all: 'Any time',
    '1d': 'Past 24 hours',
    '7d': 'Past 7 days',
    '30d': 'Past 30 days',
};

const dateRangeDays: Record<DateRange, number | null> = {
    all: null,
    '1d': 1,
    '7d': 7,
    '30d': 30,
};

const DAY_MS = 24 * 60 * 60 * 1000;

type DatedApplication = {
    status: string;
    applied_at: string;
};

export type ApplicationFilters = {
    status?: string;
    dateRange?: DateRange;
    sort?: 'newest' | 'oldest';
};

// Filters by status and submission date, then sorts by submission date
export function filterApplications<T extends DatedApplication>(
    applications: T[],
    { status = '', dateRange = 'all', sort = 'newest' }: ApplicationFilters,
    now: Date = new Date(),
) {
    const days = dateRangeDays[dateRange];
    const since = days === null ? null : now.getTime() - days * DAY_MS;

    return applications
        .filter((application) => !status || application.status === status)
        .filter((application) => since === null || Date.parse(application.applied_at) >= since)
        .sort((a, b) => {
            const difference = Date.parse(a.applied_at) - Date.parse(b.applied_at);
            return sort === 'oldest' ? difference : -difference;
        });
}

// Groups applications by the posting they were submitted to
export function groupByJob<T extends { job_id: string }>(applications: T[]) {
    const groups = new Map<string, T[]>();

    applications.forEach((application) => {
        groups.set(application.job_id, [...(groups.get(application.job_id) ?? []), application]);
    });

    return groups;
}

// Number of applications in each status, leaving out statuses with none
export function countByStatus(applications: { status: string }[]) {
    const counts: Record<string, number> = {};

    applications.forEach(({ status }) => {
        counts[status] = (counts[status] ?? 0) + 1;
    });

    return counts;
}

export const PostingViewValues = ['active', 'archived', 'all'] as const;

export type PostingView = (typeof PostingViewValues)[number];

export const postingViewLabels: Record<PostingView, string> = {
    active: 'Active postings',
    archived: 'Archived postings',
    all: 'All postings',
};

// Archived postings are kept out of the way unless the recruiter asks for them
export function filterPostings<T extends { status: string }>(jobs: T[], view: PostingView) {
    if (view === 'all') return jobs;

    return jobs.filter((job) => (job.status === 'Archived') === (view === 'archived'));
}

type ApplicantName = { first_name: string; last_name: string } | null | undefined;

// The applicant's full name, or a placeholder when their profile could not be read
export function applicantName(applicant: ApplicantName) {
    const name = [applicant?.first_name, applicant?.last_name]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(' ');

    return name || 'Unknown applicant';
}

// Resume months are stored as dates at midnight UTC, so they are read back in UTC
const monthFormat = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

function formatMonth(value: string | null | undefined) {
    if (!value) return '';
    const time = Date.parse(value);
    return Number.isNaN(time) ? '' : monthFormat.format(time);
}

// "Jan 2024 – Jun 2025", or "Jan 2024 – Present" when the entry has no end month
export function formatMonthRange(start: string | null | undefined, end?: string | null) {
    const from = formatMonth(start);
    if (!from) return '';

    return `${from} – ${formatMonth(end) || 'Present'}`;
}

// Links typed by a Worker are only rendered when they are web addresses, never `javascript:` and the like
export function safeWebUrl(value: string | null | undefined) {
    if (!value) return null;

    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
        return null;
    }
}
