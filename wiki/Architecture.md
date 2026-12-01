# Architecture

```
Browser (React, Chakra UI)
   │  pages and components ─────────── App/src/app, App/src/components
   │  Server Actions (backend) ──────── App/src/app/**/actions.ts
   ▼
Next.js on Vercel ── Google Gemini (AI features) ── App/src/lib/ai
   │
   ▼
Supabase: PostgreSQL, Auth, Storage ── App/src/lib/supabase, App/supabase/migrations
```

## Frontend

Next.js App Router pages in `App/src/app`: `(auth)` for sign-in and sign-up, `(main)` for the signed-in app. Shared components are in `App/src/components`. The signed-in user's profile is loaded once by the main layout and shared through a React context.

## Backend

- **Server Actions** (`actions.ts` next to the pages) run on the server: creating and editing resumes and postings, updating application statuses, and the three AI features. They check their input again with the same zod schemas as the forms (`App/src/utils/forms`).
- **Supabase** stores the data. Row-level security decides who can read or change each row (a Worker only their own resumes, a Recruiter only applications to their own postings). Database triggers create the notifications; database functions handle candidate search and deadline reminders. The original tables were created in the Supabase dashboard; changes since Sprint 3 are kept as migrations in `App/supabase/migrations`.
- **Storage** holds profile pictures and resume files, each in a folder named after its owner.
- **Route guard** (`App/src/proxy.ts`): signed-out users go to sign-in; Worker-only and Recruiter-only pages redirect the other role.

## AI features

All Gemini calls go through `App/src/lib/ai/gemini.ts` (server-only, so the API key never reaches the browser). Prompts and response schemas are in `App/src/lib/ai/prompts.ts`. Details in [`Documentation/AI_Features.md`](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/Documentation/AI_Features.md).

## Quality and CI

GitHub Actions (`.github/workflows`) on every push and pull request with code changes:

1. **Lint and static analysis:** ESLint with SonarSource's rules (`eslint-plugin-sonarjs`), duplicate code check (jscpd), type check. Reports uploaded with each run.
2. **Unit tests** (Vitest, `App/tests/unit`) with coverage, then the production build.
3. **Acceptance tests** (Playwright, `App/tests/e2e`) against a real Supabase project; CI writes each story's results onto its issue.
4. **CodeQL** security analysis, results under Security → Code scanning.
