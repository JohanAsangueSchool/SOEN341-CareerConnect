// Pure helpers for the Worker home page, kept free of React and Supabase so they can be unit tested
import { countByStatus } from './dashboard';
import { ApplicationStatusEnumValues } from './enums';
import { formatDeadline } from './jobs';

const DAY_MS = 24 * 60 * 60 * 1000;

type HomeApplication = { status: string; applied_at: string };

export type ApplicationSummary = {
    total: number;
    lastWeek: number;
    inProgress: number;
    interviews: number;
    offers: number;
    // Share of applications a recruiter has acted on, as a whole percentage, or null with none
    responseRate: number | null;
    counts: Record<string, number>;
};

export function summarizeApplications(
    applications: HomeApplication[],
    now: Date = new Date(),
): ApplicationSummary {
    const counts = countByStatus(applications);
    const total = applications.length;
    const since = now.getTime() - 7 * DAY_MS;
    const responded = total - (counts['Applied'] ?? 0);

    return {
        total,
        lastWeek: applications.filter((a) => Date.parse(a.applied_at) >= since).length,
        inProgress: (counts['Under Review'] ?? 0) + (counts['Interview'] ?? 0),
        interviews: counts['Interview'] ?? 0,
        offers: counts['Offered'] ?? 0,
        responseRate: total === 0 ? null : Math.round((responded / total) * 100),
        counts,
    };
}

// Statuses in pipeline order with their share of all applications, leaving out statuses with none
export function statusBreakdown(counts: Record<string, number>) {
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

    return ApplicationStatusEnumValues.filter((status) => counts[status]).map((status) => ({
        status,
        count: counts[status],
        percent: total === 0 ? 0 : (counts[status] / total) * 100,
    }));
}

type SavedJob = {
    job_id: string;
    jobs: { status: string; application_deadline: string | null } | null;
};

// Open saved jobs whose deadline is today or later, soonest first. `today` is `YYYY-MM-DD`.
export function upcomingDeadlines<T extends SavedJob>(savedJobs: T[], today: string, limit = 3) {
    return savedJobs
        .filter(
            (saved) =>
                saved.jobs?.status === 'Open' &&
                !!saved.jobs.application_deadline &&
                saved.jobs.application_deadline >= today,
        )
        .sort((a, b) => a.jobs!.application_deadline!.localeCompare(b.jobs!.application_deadline!))
        .slice(0, limit);
}

// Whole days from `today` to `deadline`, both `YYYY-MM-DD`
export function daysUntil(deadline: string, today: string) {
    return Math.round((Date.parse(deadline) - Date.parse(today)) / DAY_MS);
}

// "Today", "Tomorrow" or the date, for a deadline on or after `today` (both `YYYY-MM-DD`)
export function deadlineLabel(deadline: string, today: string) {
    const days = daysUntil(deadline, today);
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return formatDeadline(deadline);
}

export function greeting(now: Date = new Date()) {
    const hour = now.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
}

// Local `YYYY-MM-DD` of a date
function dayKey(date: Date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

// Applications submitted on each of the last `days` days (local time), oldest first, today last
export function dailyActivity(
    applications: { applied_at: string }[],
    days = 30,
    now: Date = new Date(),
) {
    const counts = new Map<string, number>();
    applications.forEach(({ applied_at }) => {
        const key = dayKey(new Date(applied_at));
        counts.set(key, (counts.get(key) ?? 0) + 1);
    });

    return Array.from({ length: days }, (_, index) => {
        const date = new Date(now);
        date.setDate(now.getDate() - (days - 1 - index));
        const key = dayKey(date);
        return { date: key, count: counts.get(key) ?? 0 };
    });
}
