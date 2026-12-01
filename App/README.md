# CareerConnect app

The Next.js application. See the [root README](../README.md) for the project, its structure and the setup.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app locally at http://localhost:3000 |
| `npm run build` / `npm run start` | Builds and serves the production version |
| `npm run lint` | ESLint, including the SonarJS static analysis rules |
| `npm run test:unit` | Unit tests (`tests/unit`, Vitest) |
| `npm run test:coverage` | Unit tests with a coverage report in `coverage/` |
| `npm test` | Acceptance tests (`tests/e2e`, Playwright); `npm run test:ui` opens them in the Playwright UI |
| `npm run test:ai-eval` | Evaluation of the AI features against Gemini (`tests/ai-eval`); report in `test-results/ai-eval/` |

## Environment

`.env` in this folder (never committed):

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The app |
| `GEMINI_API_KEY` | The AI features, their acceptance tests and `test:ai-eval` |
| `E2E_WORKER_EMAIL`, `E2E_WORKER_PASSWORD`, `E2E_WORKER_FIRST_NAME`, `E2E_WORKER_LAST_NAME`, `E2E_RECRUITER_EMAIL`, `E2E_RECRUITER_PASSWORD` | The acceptance tests (the two seeded test accounts) |

In CI the same names are repository secrets. Details on the acceptance tests are in [Documentation/Acceptance_Tests_Sprint_2.md](../Documentation/Acceptance_Tests_Sprint_2.md).
