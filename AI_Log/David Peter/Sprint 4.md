### Task: Sprint 4 Planning and Gap Check

**Tool**

Claude Code (with Claude in Chrome to read the Sprint 4 handout on Moodle)

**Purpose of AI Use**

To get help reading the Sprint 4 requirements and checking which features were already built, so I only worked on what was missing.

**Prompt**

"Use Claude in Chrome to check features for Sprint 4", then "I believe feature 6 is already done since last sprint. Please confirm" and "Build US-26, then do feature 3 and then feature 2. Pause before every feature is started."

**AI-Suggested Content**

- A summary of the Sprint 4 handout: the features, unit tests in CI, code review on every pull request, static analysis and AI validation.
- A check of each feature against the code on `main`. It confirmed Feature 6 was done, and found that US-26 (AI job matching) had already been built by a teammate, while Feature 3 was missing one piece: attaching a resume when applying.

**Validation**

I compared the summary with the handout myself and checked the features in the app. The AI first said US-26 was not built because my local copy was 20 commits behind `main`. I caught this and had it check again against the latest `main`.

**Decision**

I asked the AI to pause before each feature and to plan with me by asking design questions, instead of handing me a finished plan. Since US-26 was already built, I chose to validate and document it instead of rebuilding it.

**Reflection**

AI saved time reading the handout and the code. The outdated local copy showed me that I need to check its answers against the latest code before acting on them.

**Responsible Person:** David Peter

---

### Task: AI Feature Validation (Section 5.4)

**Tool**

Claude Code

**Purpose of AI Use**

To get help documenting how our three AI features are validated: resume feedback (US-25), job matching (US-26) and the cover letter (US-13).

**Prompt**

"Validate and document US-26, then pause."

**AI-Suggested Content**

- `Documentation/AI_Features.md`: the shared Gemini setup, how each feature checks the AI's answer (answer schemas, dropping job references the AI made up, using only facts from the resume), what happens when the AI fails or is busy, and privacy.
- Marking the US-26 acceptance tests as passing in the acceptance test document.

**Validation**

I tried each AI feature in the app with a real resume and checked that the answers matched the resume and postings. I ran the AI acceptance tests and confirmed that CI passed on the pull request.

**Decision**

I kept the document to what the code actually does and merged it in #69. We also noted that the free Gemini quota (20 requests per model per day) runs out quickly because the Jobs page loads recommendations on every visit.

**Reflection**

AI was good at explaining the existing code in plain words. I made sure every claim in the document matched the code and what I saw in the app.

**Responsible Person:** David Peter

---

### Task: Feature 3: Attach a Resume When Applying (US-05, AC-08.4)

**Tool**

Claude Code

**Purpose of AI Use**

To get help building the missing part of Feature 3: a Worker picks one of their resumes when applying, and the recruiter can open that resume from the application.

**Prompt**

"Plan this with me", then my answers to its design questions, and "Start working on 3 as tests run for the PR."

**AI-Suggested Content**

- Design options, each with a recommendation: a confirm dialog with a resume picker, a read-only resume page for recruiters, and a separate small pull request for a form bug.
- The apply dialog, the recruiter's resume page (with a short-lived link to the uploaded file), the database query changes, and updated acceptance tests (AC-05.1, AC-05.4, AC-08.4).
- A fix for a bug where clicking Sign in before the page finished loading put the email and password in the URL. The fix sends forms as POST.

**Validation**

I tried the full flow as a Worker and as a Recruiter: applying with a resume, the message for a Worker with no resume, and opening the resume as the recruiter. CI failed several times (another account shared the test Worker's name, and other tests still clicked the old Apply button). I had the AI find and fix each cause, and both pull requests then passed every check.

**Decision**

I picked the dialog with a resume picker and the read-only resume page, and kept the form fix in its own pull request (#70 and #71). I made sure no test account details went into the pull requests.

**Reflection**

AI wrote most of the code quickly, but the CI failures needed careful debugging. Making the design choices myself kept the feature the way the team wanted.

**Responsible Person:** David Peter

---

### Task: Unit Tests in CI (#86)

**Tool**

Claude Code

**Purpose of AI Use**

To get help writing unit tests for my features (resume files, saved jobs, candidate search, cover letter) and for as much of the app's logic as possible, run automatically in CI.

**Prompt**

"Complete the unit tests then", "Check GitHub, could unit tests be in another branch?" and "Add all tests for the most coverage possible."

**AI-Suggested Content**

- A check of every branch, which showed that no one had written these tests yet and that they would not overlap with Johan's or Sara's tests.
- 286 Vitest tests for the database queries, file uploads, form rules, server actions, the three AI features and the page access rules. The database, Gemini and Next.js are replaced with stand-ins, so the tests never use the network or the Gemini quota.

**Validation**

I ran the tests locally (all 286 pass), along with lint and the type check. In CI, one test failed because GitHub runs an older Node version; the AI found the cause and fixed it, and the pull request passed all checks. Logic code coverage went from about 7% to about 88%.

**Decision**

I did not try to unit test the pages and components. That would have needed new test libraries close to the deadline, and the Playwright acceptance tests already cover the pages. I also did not add the coverage tool, because Johan's branch adds it. The tests were merged in #109.

**Reflection**

AI made it possible to write many tests quickly. I checked that the tests test real behaviour and not just the mocks, and decided when the coverage was good enough.

**Responsible Person:** David Peter

---

### Task: Fixing the Main Branch After Merges

**Tool**

Claude Code

**Purpose of AI Use**

To find out why `main` was failing in CI after several pull requests were merged close together, and fix it before the deadline.

**Prompt**

"Do I need to do anything for CI on GitHub?" and "OK, check what's wrong."

**AI-Suggested Content**

- The first cause: #107 added city, field and bio to the account form while my unit tests were open, so the tests were missing the new fields and the build failed its type check. The fix added the fields and tests for their limits (#111).
- The second cause: the resume upload tests timed out. By timing an upload against our database, it found the test Worker account has over 540 leftover resumes (resumes sent with an application can't be deleted), which makes an upload take about 12 seconds, while the test waited 5. The fix gives these tests up to 30 seconds (#112).

**Validation**

I checked the CI logs and the page snapshots from the failed tests, ran the failing tests locally before and after each fix, and confirmed that `main` passes every check after both fixes were merged.

**Decision**

I fixed the tests instead of deleting the leftover resumes from the shared database, since that would remove data the whole team uses. I flagged the leftover resumes for the team to deal with after the deadline.

**Reflection**

Pull requests that pass CI alone can still break `main` together. The AI was useful for reading long CI logs quickly, but the real cause of the upload failures only showed up once we measured the timing.

**Responsible Person:** David Peter
