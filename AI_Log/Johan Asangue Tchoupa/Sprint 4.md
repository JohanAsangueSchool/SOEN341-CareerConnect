# AI Log — Sprint 4

**Tool used:** Claude Code

All seven entries come from merging the static analysis pull request ([#110](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/110)) with `main` while teammates kept merging their own Sprint 4 work.

## Task 4.1: Merge Conflict — Two Versions of the Same Test File

**Purpose of AI Use**

Merge conflict resolution. PR #110 could not be merged, and its checks did not run.

**Chat Link or Prompt/Response**

**Prompt:** "Pull request #110, fix it."

**AI-Suggested Content**

AI merged `main` into the branch and found an add/add conflict in `App/tests/unit/home.test.ts`: both branches had created the file, mine with tests for `daysUntil` and `deadlineLabel`, `main` (cb2308a) with tests for `summarizeApplications`, `statusBreakdown` and `dailyActivity`. AI kept every test from both sides in one file with a single import.

**Validation**

Ran the unit tests: every test from both versions passed.

**Decision**

Accepted.

**Reflection**

GitHub runs no Actions on a conflicting pull request, which is why the PR showed no checks at all.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.2: Merge Conflict — `main` Was Already Failing

**Purpose of AI Use**

Debugging after the merge. Seven unit tests failed and the type check failed.

**Chat Link or Prompt/Response**

**Prompt:** "Pull request #110, fix it." (same session)

**AI-Suggested Content**

AI checked the CI runs on `main` and showed the failures came from `main`, not the merge: #107 added city, field and bio to the account form, but the tests from cb2308a still used the old form. Because `next build` type-checks test files, the same errors also stopped the acceptance test server from starting. AI added the new fields to the test data and a test for the bio length limit.

**Validation**

Unit tests, type check and production build passed locally.

**Decision**

Accepted.

**Reflection**

One outdated test file broke both CI jobs on `main`. Checking `main`'s own CI before blaming the merge saved time.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.3: Merge Conflict — Tests Written for the Old Behaviour

**Purpose of AI Use**

Merge conflict resolution. Five of `main`'s new unit tests failed against my branch.

**Chat Link or Prompt/Response**

**Prompt:** "Pull request #110, fix it." (same session)

**AI-Suggested Content**

AI explained that the tests assumed a save always succeeds, but my branch fixed `updateResume`, `updateJob`, `postJob` and `replaceResumeFile` to report "not found" when row-level security silently skips another user's row. AI updated the mocks to return the updated row and added tests for the new cases.

**Validation**

Read each test change, then ran the unit tests (367 passed).

**Decision**

Accepted. Changing the tests was correct here because the old behaviour was the bug.

**Reflection**

A merge can be clean in Git and still break behaviour, so tests must run after every merge.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.4: Merge Conflict — Notifications Page Changed on Both Sides

**Purpose of AI Use**

Code review of an automatic merge.

**Chat Link or Prompt/Response**

**Prompt:** "Pull request #110, fix it." (same session)

**AI-Suggested Content**

Git merged `notifications/page.tsx` automatically: my branch had wrapped `loadNotifications` in `useCallback` (static analysis finding SA-01), and #108 had moved the read/unread logic into `notificationHelpers.ts`. AI reviewed the merged diff and confirmed the two changes touched different parts of the page.

**Validation**

Lint, type check and the `notificationHelpers` unit tests passed.

**Decision**

Accepted as merged by Git.

**Reflection**

An automatic merge of the same file still needs a review.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.5: Merge Conflict — Lock File Out of Sync

**Purpose of AI Use**

Debugging. After pushing, CI failed at `npm ci` with "Missing: yaml@2.9.1 from lock file".

**Chat Link or Prompt/Response**

**Prompt:** "Acceptance tests failed:" followed by the `npm ci` log.

**AI-Suggested Content**

AI explained that my local npm 11 (Node 25) writes `package-lock.json` differently from CI's npm 10 (Node 20), and dropped an entry npm 10 needs. AI regenerated the lock file with `npx npm@10 install` and moved CI to Node 22, which the Google Gemini and Supabase packages now require. The same thing happened again after a later merge and was fixed the same way.

**Validation**

`npm ci --dry-run` passed with both npm 10 and npm 11.

**Decision**

Accepted.

**Reflection**

The lock file should be regenerated with the same npm version as CI after every merge or install.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.6: Merge Conflict — Same Tests Fixed Twice

**Purpose of AI Use**

Merge conflict resolution. The PR showed only two checks.

**Chat Link or Prompt/Response**

**Prompt:** "Why are there only 2 checks now fix it, also for pull request #110 resolve merge conflicts"

**AI-Suggested Content**

AI explained the PR was conflicting again, so GitHub ran only the Vercel checks. A teammate's #111 had fixed the same account form tests as my branch, causing conflicts in `job_account_forms.test.ts` and `server_actions.test.ts`. AI kept `main`'s more complete tests, which also check empty values and every length limit.

**Validation**

Unit tests (368 passed), lint, type check, and the lock file check.

**Decision**

Accepted. `main`'s version was the better one to keep.

**Reflection**

The PR stayed open too long while `main` kept changing. It should be merged as soon as its checks pass.

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.7: Merge Conflict — Merged Code Failing the New Lint Rules

**Purpose of AI Use**

Merge conflict resolution. The merged tests from `main` failed the SonarJS rules my PR adds.

**Chat Link or Prompt/Response**

**Prompt:** "Why are there only 2 checks now fix it, also for pull request #110 resolve merge conflicts" (same session)

**AI-Suggested Content**

AI found two `void` statements in `main`'s account form test, which break `sonarjs/void-use` and would fail the build once merged. AI replaced them with an explicit expected object, keeping the test's meaning.

**Validation**

`npm run lint` reported 0 errors and the test still passed.

**Decision**

Accepted.

**Reflection**

New static analysis rules also apply to code written by others, so teammates should run `npm run lint` before pushing.

**Responsible Person:** Johan Asangue Tchoupa
