# CareerConnect

CareerConnect is a web platform that helps people with their job search: job seekers manage their resumes, find postings, apply and track their applications, and recruiters post jobs and review candidates.

[Deployment](https://soen-341-career-connect-concordia10.vercel.app)

## Problem

When searching for a job, people often apply at multiple places with multiple resumes, which makes it difficult to stay organized across the process.

## Solution

With one CareerConnect account, job seekers can browse job offers, manage their resumes, submit applications and track their progress. Recruiters post and manage job offers and review the candidates who apply.

## Features

- **Accounts and profiles:** sign up and sign in as a job seeker or a recruiter, edit the profile and profile picture.
- **Resumes:** create resumes on the site or upload a PDF or Word file, then replace or delete them.
- **Job search:** search and filter postings by keyword, location, category and job type, view a posting's details, save postings for later.
- **Applications:** apply with one of your resumes, track each application's status (Applied, Under Review, Interview, Offered, Rejected) and see your application history.
- **Recruiter dashboard:** create, edit, archive and restore postings, filter the applications received by status or date, review candidates and update their status, search candidates and keep a list of favorites.
- **Notifications and analytics:** in-app notifications for status changes, interview invitations, new applications, new jobs in your fields and upcoming deadlines; a status breakdown and applications over time.
- **AI features** (Google Gemini), documented in [Documentation/AI_Features.md](Documentation/AI_Features.md):
    - **AI resume feedback:** strengths and ranked suggestions for a resume, read from its uploaded PDF and its fields.
    - **AI job matching:** the open postings that best fit the job seeker's resumes, with the reason for each.
    - **AI cover letter generator** (team-proposed): a cover letter for a posting, written only from the chosen resume.

## Team Members

- Johan Asangue Tchoupa, @JohanAsangueSchool
- Jiaxin Li, @jiaxin-ce
- Sara Loudagh, @saraludus
- David Peter, @davidpeter1123
- Xinlei Tian, @zaynezzz

## Repository Structure

| Path | Contents |
|---|---|
| [`App/`](App) | The Next.js application (production code, tests and their configuration) |
| [`App/src/app/`](App/src/app) | Pages and routes: `(auth)` for sign-in and sign-up, `(main)` for the signed-in app. The `actions.ts` files next to the pages are the **backend**: Next.js Server Actions that run on the server |
| [`App/src/components/`](App/src/components) | **Frontend** React components shared by the pages (`ui/` holds the Chakra UI setup) |
| [`App/src/lib/`](App/src/lib) | Server-side services: `ai/` (Gemini client, prompts, response schemas) and `supabase/` (database, auth and storage clients and queries) |
| [`App/src/utils/`](App/src/utils) | Pure helpers and form schemas, covered by unit tests |
| [`App/supabase/migrations/`](App/supabase/migrations) | **Backend** database schema: tables, row-level security, triggers and functions (PostgreSQL on Supabase) |
| [`App/tests/unit/`](App/tests/unit) | Unit tests (Vitest) |
| [`App/tests/e2e/`](App/tests/e2e) | Acceptance tests (Playwright), one or more per user story |
| [`App/tests/ai-eval/`](App/tests/ai-eval) | Evaluation of the AI features with representative and edge-case inputs |
| `App/*.config.*`, `App/package.json`, `App/tsconfig.json` | **Configuration**: Next.js, ESLint (with SonarJS static analysis), Prettier, Vitest, Playwright, TypeScript |
| [`.github/workflows/`](.github/workflows) | **CI/CD workflows**: lint and static analysis, type check, unit tests, build, acceptance tests, AI evaluation, CodeQL |
| [`.github/scripts/`](.github/scripts) | **Supporting scripts**: writes the acceptance test results onto each user story issue |
| [`Documentation/`](Documentation) | User stories per sprint, acceptance tests, AI feature documentation |
| [`Minutes/`](Minutes) | Meeting minutes |
| [`AI_Log/`](AI_Log) | Each member's AI usage log, per sprint |
| [`Contributions_Log/`](Contributions_Log) | Each member's contribution log, per sprint |

## Branching Strategy

- **main** is the production branch: Vercel deploys it, and CI runs the full test suite on it.
- Each feature or fix is developed on its own branch (`feature/…`, `fix/…`, `docs/…`).
- Every change reaches **main** through a pull request reviewed by at least one team member other than the author, after CI passes.

## Technologies

- **Next.js:** full-stack React framework (TypeScript); serves the pages and runs the server actions.
- **PostgreSQL / Supabase:** database, authentication and file storage.
- **Chakra UI:** React component library.
- **Google Gemini API:** the AI features.
- **Vitest and Playwright:** unit and acceptance tests; **ESLint with SonarJS** and **CodeQL** for static analysis.
- **GitHub Actions and Vercel:** CI and deployment.

## Setup Instructions

Change into the application directory and install the dependencies:

```bash
cd App
npm install
```

Create `App/.env` with the Supabase project keys (and, for the AI features, a Gemini API key):

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
GEMINI_API_KEY=...
```

Run the app at http://localhost:3000:

```bash
npm run dev
```

See [App/README.md](App/README.md) for the tests and other scripts.
