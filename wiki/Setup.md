# Setup

## Requirements

- Node.js 22 (CI uses 22; the Gemini and Supabase packages need it)
- A Supabase project, and optionally a Google Gemini API key for the AI features

## Run the app

```bash
cd App
npm install
npm run dev
```

Create `App/.env` first:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
GEMINI_API_KEY=...            # optional: the AI features say they are unavailable without it
```

The team's Supabase project already has the database. The original tables were created in the Supabase dashboard; `App/supabase/migrations` holds the changes made since Sprint 3, which must be applied to the project in order.

## Run the tests

| Command | What it runs |
|---|---|
| `npm run lint` | ESLint with the SonarJS static analysis rules |
| `npm run lint:duplication` | Duplicate code check (jscpd) |
| `npm run test:unit` | Unit tests |
| `npm run test:coverage` | Unit tests with a coverage report |
| `npm test` | Acceptance tests; also need the `E2E_*` test account variables in `App/.env` |
| `npm run test:ai-eval` | AI feature evaluation against Gemini |

## Branches

`main` is production and is deployed by Vercel. Each change is made on its own branch (`feature/…`, `fix/…`, `docs/…`) and reaches `main` through a reviewed pull request after CI passes.
