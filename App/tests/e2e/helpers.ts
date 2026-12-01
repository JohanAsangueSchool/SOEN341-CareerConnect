import { type Locator, type Page, expect, test } from '@playwright/test';
import path from 'node:path';

/** What the AI features show when Gemini's free tier is busy or out of its daily quota. */
const AI_BUSY = /The free AI service is busy right now/;

/**
 * Waits up to 90 s (three free-tier models, 25 s each) for an AI answer
 * (`answer`) or the busy message inside `scope`. The free tier allows only a
 * few requests per model per day; when they run out, the app's failure
 * handling shows the busy message, which is checked here, and the test is
 * skipped with that reason instead of failing on a limit outside the app.
 * Any other error still fails the test.
 */
export async function awaitAiAnswer(scope: Locator, answer: Locator) {
    const busy = scope.getByText(AI_BUSY);
    await expect(answer.or(busy).first()).toBeVisible({ timeout: 90_000 });
    skipIfAiBusy(await busy.isVisible());
}

/** Skips the test when the AI features reported Gemini as busy (see awaitAiAnswer). */
export function skipIfAiBusy(busy: boolean) {
    // Skipped, not failed: the free tier's daily quota is outside the app, and
    // the busy message shown is the expected failure handling.
    test.skip(busy, 'Gemini free tier is busy or out of quota; the app showed its busy message.');
}

/** Whether the AI busy message is showing inside `scope`. */
export function aiBusy(scope: Locator) {
    return scope.getByText(AI_BUSY).isVisible();
}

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

/**
 * Waits until React has hydrated the page's form. Before that, clicking submit
 * makes the browser send the form natively instead of running the page's
 * handler, so the test would wait for a redirect that never comes. React tags
 * the DOM nodes it hydrates with `__reactFiber…` keys.
 */
export async function waitForHydration(page: Page, selector = 'form') {
    await page.waitForFunction(
        (sel) => {
            const element = document.querySelector(sel);
            return !!element && Object.keys(element).some((key) => key.startsWith('__reactFiber'));
        },
        selector,
        { timeout: 20_000 },
    );
}

/** Signs in through the real form and waits for the redirect to the home page. */
export async function signIn(page: Page, email: string, password: string) {
    await page.goto('/signin');
    await waitForHydration(page);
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

/**
 * How long a test waits for a resume file to be uploaded, replaced or deleted.
 * The shared Worker account keeps every resume sent with an application (they
 * can't be deleted), so its resume page grows with each test run and a file
 * change can take well over the default 5 seconds.
 */
export const STORAGE_TIMEOUT = 30_000;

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

/**
 * Applies to the open job page: Apply Now opens a dialog where the Worker picks
 * a resume (US-05); this submits with the resume it preselects. The Worker
 * account must have at least one non-archived resume.
 */
export async function applyWithResume(page: Page) {
    await page.getByRole('button', { name: 'Apply Now' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Resume')).toBeVisible();
    await dialog.getByRole('button', { name: 'Submit application' }).click();
}

/** A title that is unique per run and identifiable as test data. */
export function uniqueTitle(label: string): string {
    return `[E2E] ${label} ${Date.now()}`;
}

/** Creates a resume with just a title and returns to the list page. */
export async function createResume(page: Page, title: string) {
    await page.goto('/resumes/edit');
    await waitForHydration(page);
    await page.getByLabel('Title').fill(title);
    await page.getByRole('button', { name: 'Create Resume' }).click();
    await expect(page).toHaveURL('/resumes');
    await expect(resumeCard(page, title)).toBeVisible();
}

/** Creates a resume with a title, a summary and optional skills, for the AI tests. */
export async function createResumeWithSummary(
    page: Page,
    title: string,
    summary: string,
    skills: string[] = [],
) {
    await page.goto('/resumes/edit');
    await waitForHydration(page);
    await page.locator('fieldset').first().getByLabel('Title').fill(title);
    await page.getByLabel('Summary').fill(summary);
    const section = resumeSection(page, 'Skills');
    for (const [index, skill] of skills.entries()) {
        await section.getByRole('button', { name: 'Add' }).click();
        await section.getByLabel('Name').nth(index).fill(skill);
    }
    await page.getByRole('button', { name: 'Create Resume' }).click();
    await expect(page).toHaveURL('/resumes');
}

/** Deletes a resume through its card, confirming in the dialog. */
export async function deleteResume(page: Page, title: string) {
    await page.goto('/resumes');
    await resumeCard(page, title).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete resume' }).click();
    await expect(page.getByText('Resume deleted.')).toBeVisible({ timeout: STORAGE_TIMEOUT });
}
