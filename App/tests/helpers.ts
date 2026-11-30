import { type Locator, type Page, expect } from '@playwright/test';
import path from 'node:path';

/** Stored sessions produced by auth.setup.ts. */
export const WORKER_STATE = path.join(__dirname, '.auth', 'worker.json');
export const RECRUITER_STATE = path.join(__dirname, '.auth', 'recruiter.json');

/**
 * Reads a required environment variable, failing with an actionable message
 * rather than letting a test fail later on an empty credential.
 */
export function requireEnv(name: string): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(
            `Missing environment variable ${name}. The acceptance suite needs the ` +
                `Supabase keys and the two seeded test accounts — see "Running the tests" in ` +
                `Documentation/Acceptance_Tests_Sprint_2.md.`,
        );
    }

    return value;
}

export const worker = {
    get email() {
        return requireEnv('E2E_WORKER_EMAIL');
    },
    get password() {
        return requireEnv('E2E_WORKER_PASSWORD');
    },
    get firstName() {
        return requireEnv('E2E_WORKER_FIRST_NAME');
    },
    get lastName() {
        return requireEnv('E2E_WORKER_LAST_NAME');
    },
    get fullName() {
        return `${worker.firstName} ${worker.lastName}`;
    },
};

export const recruiter = {
    get email() {
        return requireEnv('E2E_RECRUITER_EMAIL');
    },
    get password() {
        return requireEnv('E2E_RECRUITER_PASSWORD');
    },
};

/** Signs in through the real form and waits for the redirect to the home page. */
export async function signIn(page: Page, email: string, password: string) {
    await page.goto('/signin');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Login' }).click();
    // The first sign-in of a run also waits for `next dev` to compile the home
    // page, which can take longer than the default five seconds.
    await expect(page).toHaveURL('/', { timeout: 20_000 });
}

/** The header's avatar menu trigger. */
export function avatarMenu(page: Page): Locator {
    return page.locator('header').getByRole('button', { name: 'Account menu' });
}

/** Opens the notifications list from the header bell and returns it. */
export async function openNotifications(page: Page): Promise<Locator> {
    await page.goto('/');
    await page.locator('header').getByRole('button', { name: 'Notifications' }).click();
    const list = page.getByRole('dialog');
    await expect(list.getByText('Notifications', { exact: true })).toBeVisible();
    return list;
}

/** Opens the avatar menu and signs out. */
export async function signOut(page: Page) {
    await avatarMenu(page).click();
    await page.getByRole('menuitem', { name: 'Logout' }).click();
    await expect(page).toHaveURL('/signin');
}

/**
 * A fieldset on the resume editor, located by its legend — used to scope
 * selectors because "Establishment", "Description" and "Add" each appear in
 * more than one section.
 */
export function resumeSection(page: Page, legend: string): Locator {
    return page.locator('fieldset').filter({ has: page.getByText(legend, { exact: true }) });
}

/**
 * A resume card on the list page, located by its title: the closest element
 * around the title heading that also holds that resume's Edit link.
 */
export function resumeCard(page: Page, title: string): Locator {
    return page
        .getByRole('heading', { name: title, exact: true })
        .locator('xpath=ancestor::div[.//a[contains(@href, "/resumes/edit?id=")]][1]');
}

/**
 * How long a test of a feature that is not built yet waits for it. These tests
 * are expected failures (`test.fail()`), so a short wait keeps them quick.
 */
export const NOT_BUILT_TIMEOUT = 3_000;

/** Opens the first posting on the job listing and waits for its detail page. */
export async function openFirstJob(page: Page) {
    await page.goto('/jobs');
    const view = page.getByRole('link', { name: 'View' }).first();
    await expect(view).toBeVisible();
    await view.click();
    await expect(page).toHaveURL(/\/jobs\/[^/?]+/);
}

/**
 * An application card on the Recruiter's applications page that belongs to the
 * shared Worker account. Requires the Worker to have applied to one of the
 * Recruiter's postings.
 */
export function workerApplicationCard(page: Page): Locator {
    return page
        .getByText(worker.fullName, { exact: true })
        .locator('xpath=ancestor::div[.//select[@aria-label="Application status"]][1]')
        .first();
}

/** A title that is unique per run and identifiable as test data. */
export function uniqueTitle(label: string): string {
    return `[E2E] ${label} ${Date.now()}`;
}

/** Creates a resume with just a title and returns to the list page. */
export async function createResume(page: Page, title: string) {
    await page.goto('/resumes/edit');
    await page.getByLabel('Title').fill(title);
    await page.getByRole('button', { name: 'Create Resume' }).click();
    await expect(page).toHaveURL('/resumes');
    await expect(resumeCard(page, title)).toBeVisible();
}

/**
 * The resume the shared Worker sends with real applications. A resume that was
 * sent cannot be deleted, so one fixed title is reused instead of a new
 * resume on every run.
 */
export const APPLICATION_RESUME_TITLE = '[E2E] Application resume';

/** Makes sure the Worker has the resume used for real applications. */
export async function ensureApplicationResume(page: Page) {
    await page.goto('/resumes');
    // Wait for the list to load: either a resume card or the empty state.
    await expect(
        page.getByRole('link', { name: 'Edit' }).first().or(page.getByText('No resumes yet')),
    ).toBeVisible();

    if ((await resumeCard(page, APPLICATION_RESUME_TITLE).count()) === 0) {
        await createResume(page, APPLICATION_RESUME_TITLE);
    }
}

/**
 * Applies to the posting open on the page with the application resume, for
 * real. Call ensureApplicationResume first.
 */
export async function applyWithResume(page: Page) {
    // Apply Now is enabled once the page has checked the Worker has not applied yet.
    await page.getByRole('button', { name: 'Apply Now' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Resume').selectOption({ label: APPLICATION_RESUME_TITLE });
    await dialog.getByRole('button', { name: 'Submit application' }).click();
}
