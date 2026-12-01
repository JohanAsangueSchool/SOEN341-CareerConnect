# Contribution Log — David Peter (Sprint 4)

**GitHub:** [davidpeter1123](https://github.com/davidpeter1123)

## Summary

| Activity                                  | Time spent |
| ----------------------------------------- | ---------- |
| Sprint 4 planning and gap check           | 1 h        |
| AI feature validation (section 5.4)       | 2 h        |
| Feature 3: attach a resume when applying  | 4 h        |
| Form fix and CI debugging                 | 2.5 h      |
| Fixing `main` after merges                | 2 h        |
| Unit tests in CI                          | 3 h        |
| Documentation and logs                    | 1 h        |
| **Total**                                 | **15.5 h** |

## Sprint 4 planning and gap check

| Date | Contribution | Link |
|---|---|---|
| 2026-11-29 | Read the Sprint 4 handout and checked each feature against `main`: Feature 6 already done, US-26 already built by a teammate, Feature 3 missing resume attachment | [Sprint 4 user stories](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/Documentation/User_Stories_Sprint_4.md) |

## AI feature validation (section 5.4)

| Date | Contribution | Link |
|---|---|---|
| 2026-11-29 | Pull request: document how the AI features are validated, and mark the US-26 tests as passing | [#69](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/69) |
| 2026-11-29 | Document AI feature validation (resume feedback, job matching, cover letter) | [da37b9a](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/da37b9a) |
| 2026-11-29 | AI features document | [AI_Features.md](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/Documentation/AI_Features.md) |

## Feature 3: attach a resume when applying

| Date | Contribution | Link |
|---|---|---|
| 2026-11-29 | Pull request: attach a resume when applying, and let recruiters view it (US-05, AC-08.4) | [#70](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/70) |
| 2026-11-29 | Apply dialog with a resume picker, recruiter resume page, query changes and tests (AC-05.1, AC-05.4, AC-08.4) | [8c88416](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/8c88416) |
| 2026-11-29 | Apply through the resume dialog in the dashboard and notification tests | [8bcc2d1](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/8bcc2d1) |
| 2026-11-29 | Updated the acceptance test document (105 criteria: 91 pass) | [Acceptance_Tests_Sprint_2.md](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/Documentation/Acceptance_Tests_Sprint_2.md) |

## Form fix and CI debugging

| Date | Contribution | Link |
|---|---|---|
| 2026-11-29 | Pull request: send forms as POST so an early click can't put form fields in the URL | [#71](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/71) |
| 2026-11-29 | Send forms as POST and wait for the page to load in the test helpers | [cc85b5d](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/cc85b5d) |
| 2026-11-29 | Fix failing candidate tests: find the test Worker by email, since another account had the same name | [0c493d8](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/0c493d8) |
| 2026-11-30 | Fix a unit test that failed on the older Node version used by CI | [976bb88](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/976bb88) |

## Fixing `main` after merges

Several pull requests merged within minutes of each other on Nov 30 and left `main` failing. Found and fixed both causes.

| Date | Contribution | Link |
|---|---|---|
| 2026-11-30 | Pull request: the account unit tests broke the build after #107 added city, field and bio | [#111](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/111) |
| 2026-11-30 | Add the new profile fields to the account unit tests, with tests for their length limits | [a0c1bdd](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/a0c1bdd) |
| 2026-12-01 | Pull request: resume upload tests timed out because the shared test account has over 540 leftover resumes | [#112](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/112) |
| 2026-12-01 | Give the resume file tests up to 30 seconds, and update the fix after #110 moved the tests to `tests/e2e/` | [fd59d91](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/fd59d91) |

## Unit tests in CI

| Date | Contribution | Link |
|---|---|---|
| 2026-11-30 | Pull request: unit tests for resume files, saved jobs, candidates, cover letter and the rest of the app logic | [#109](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/109) |
| 2026-11-30 | 286 unit tests (Vitest); logic code coverage from about 7% to about 88% | [a2594ba](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/commit/a2594ba) |
| 2026-11-30 | Issue: unit tests for resume files, saved jobs, candidate search and cover letter | [#86](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/issues/86) |

## Documentation and logs

| Date | Contribution | Link |
|---|---|---|
| 2026-11-30 | AI usage log for Sprint 4 | [AI_Log/David Peter/Sprint 4.md](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/AI_Log/David%20Peter/Sprint%204.md) |
| 2026-11-30 | Merged pull requests | [#69](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/69), [#70](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/70), [#71](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/71), [#109](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/109), [#111](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/111), [#112](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/112) |
