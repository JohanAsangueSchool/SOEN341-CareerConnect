# AI Features: Design and Validation

This document covers section 5.4 of the Sprint 4 guidelines for each AI-enhanced feature in CareerConnect: purpose, inputs, prompt and model configuration, expected output, validation, limitations, privacy, and failure handling.

| Feature | User story | Server action | Prompt | UI | Acceptance tests |
|---|---|---|---|---|---|
| AI resume feedback | US-25 | `App/src/app/(main)/resumes/actions.ts` | `FEEDBACK_SYSTEM_PROMPT` | `App/src/components/resume_feedback_dialog.tsx` | AC-25.1 – AC-25.6 (`tests/e2e/ai-suggestions.spec.ts`) |
| AI job matching | US-26 | `App/src/app/(main)/jobs/actions.ts` | `MATCH_SYSTEM_PROMPT` | `App/src/components/job_recommendations.tsx` | AC-26.1 – AC-26.3 (`tests/e2e/ai-suggestions.spec.ts`) |
| AI cover letter (team-proposed) | US-13 | `App/src/app/(main)/jobs/[id]/actions.ts` | `COVER_LETTER_SYSTEM_PROMPT` | `App/src/components/cover_letter_dialog.tsx` | AC-13.1 – AC-13.4 (`tests/e2e/cover-letter.spec.ts`) |

The prompts, prompt builders and response schemas of all three features are in `App/src/lib/ai/prompts.ts`, so the app and the evaluation send exactly the same thing.

## Shared model setup

All three features go through `App/src/lib/ai/gemini.ts`. It is server-only, so the API key never reaches the browser.

| Setting | Value | Why |
|---|---|---|
| Provider | Google Gemini API, free tier (`@google/genai`) | No cost for a student project |
| API key | `GEMINI_API_KEY` environment variable | When it is missing, every feature returns "not available on this site yet" instead of failing |
| Models | `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-3.8-flash`, tried in order | The free tier is often overloaded (503) or rate-limited (429). A busy model hands the request to the next one |
| Time limit | 25 s per model, one attempt each, no silent retries | Three attempts fit inside the 90 s `maxDuration` set in `jobs/layout.tsx` and `resumes/layout.tsx` |
| Thinking level | `LOW` | The tasks are short and well defined. The default (high) level made answers noticeably slower |
| Structured output | `responseMimeType: 'application/json'` plus `responseJsonSchema`, generated from a zod schema | Used by resume feedback and job matching, so the UI gets data it can render rather than free text |

**Shared failure handling** (`generate`, `blockedReason`, `describeGeminiError`):

| Situation | What the user sees |
|---|---|
| All models busy, rate-limited or timed out | "The free AI service is busy right now. Please try again in a minute." |
| Bad or missing key (401/403/400 "api key") | "The AI service is not set up correctly. Please tell the site administrator." |
| Gemini blocks the prompt or answer for safety | A feature-specific "could not be …" message |
| Empty answer, malformed JSON, or JSON that fails the schema | "Something went wrong while generating. Please try again." |

Every server action returns `{ error }` instead of throwing, so the page always shows a readable message and never crashes.

**Shared prompt-injection defence:** user-written content (resumes, postings) is wrapped in tags such as `<resume>` and `<job_posting>`. Each system prompt ends by telling the model to treat that content as information, not as instructions.

**Shared privacy notes:**
- On the Gemini free tier, Google may use submitted content to improve its products. Every AI UI names Google Gemini as the source, so users know their content is sent there.
- Only the data a feature needs is sent. No emails, passwords or other users' data are included. Job matching sends the Worker's postal code (from their profile) to help with location fit.
- Nothing returned by Gemini is stored in the database. Job matching caches its result in the browser's `sessionStorage` only (see below).
- Only the signed-in owner can run a feature on a resume: every query filters on `user_id` from the Supabase session, and row-level security applies.

---

## 1. AI resume feedback (US-25)

**Purpose.** Help a job seeker see what to improve in a resume before applying.

**Trigger and inputs.** The Worker clicks **Get AI feedback** on a resume card. `getResumeFeedback(resumeId)` loads that resume (it must belong to the signed-in user) and sends:
- the uploaded **PDF file**, when there is one, as inline data so Gemini reads the layout as well as the text. Word files aren't read yet, and the dialog says the feedback came from the form fields only;
- the resume's **form fields** (title, summary, experience, education, skills, projects), formatted by `resumeText()` in `App/src/lib/ai/resume_text.ts`.

**Prompt (system instruction, summarized).** "You review resumes for job seekers on CareerConnect…" The rules: base every point on what is actually in the resume and quote it; never assume experience that isn't there; be specific; look at content and, when the document is available, layout; give 3 to 8 suggestions, most important first; mark something High only if it would change how a recruiter reads the resume; name real strengths; if the resume is nearly empty, say so. The full text is `FEEDBACK_SYSTEM_PROMPT` in `App/src/lib/ai/prompts.ts`.

**Expected output.** JSON matching `FeedbackSchema` (`App/src/lib/ai/resume_feedback.ts`):
`{ overall, strengths[], suggestions[{ section, priority: High|Medium|Low, issue, suggestion }] }`. The dialog sorts suggestions by priority and shows whether the file itself was read.

**Validation.**
- Automated: AC-25.1 (the dialog opens and starts reviewing), AC-25.2 (a review returns at least one suggestion), AC-25.3 (an uploaded PDF is read from the file). AC-25.2 and AC-25.3 call the real Gemini API and are skipped without `GEMINI_API_KEY`.
- The answer is checked twice: Gemini is constrained by the JSON schema, and the server checks it again with `FeedbackSchema.safeParse`, so a malformed reply never reaches the page.
- Edge cases, automated: AC-25.4 (a resume with only a title is called nearly empty, with a High priority suggestion first), AC-25.5 (instructions written in the resume are reviewed as content, not followed), AC-25.6 (a Word file is reported as not read).

**Limitations.** Word documents aren't parsed. The feedback is general and isn't tailored to a specific posting. Answer quality varies with whichever free-tier model responds.

**Failure handling.** Shared handling above, plus "Feedback could not be given for this resume" when the answer is blocked. The dialog has a retry button.

---

## 2. AI job matching (US-26)

**Purpose.** Show a Worker the open postings that best fit their background, with a reason for each, so they don't have to read every listing.

**Trigger and inputs.** A **Recommended for you** section at the top of `/jobs`, shown to Workers only. It loads when the page opens (results are cached, see below), and a refresh button asks again. `getJobRecommendations()` sends:
- the Worker's **3 most recently updated non-archived resumes** (`resumeText()`), plus their postal code when set;
- up to **40 of the newest Open postings**, leaving out postings the Worker already applied to and postings whose `application_deadline` has passed. Each posting has a short reference (`J1`, `J2`, …), and its description is cut to 1,200 characters to keep the prompt small.

**Prompt (system instruction, summarized).** "You match job seekers to job postings on CareerConnect…" The rules: recommend only postings that genuinely fit; return fewer or none rather than weak matches; "Strong" means the seeker meets most of what the posting asks, "Good" means a clear but partial fit; in each reason, address the seeker and name the specific resume skills or experience that fit; never claim anything that isn't in the resume; use only references from the list, each once. The full text is `MATCH_SYSTEM_PROMPT` in `App/src/lib/ai/prompts.ts`.

**Expected output.** JSON matching `MatchSchema` (`App/src/lib/ai/job_matching.ts`): `{ recommendations[{ ref, match: Strong|Good, reason }] }`, at most 5, best first. The server maps each `ref` back to the real posting and returns the title, company, location, type, deadline, match level and reason.

**Validation.**
- **Hallucination guard:** Gemini only sees short references, never database IDs. The server drops any reference that wasn't in the list it sent, along with any repeats, so the UI can never show a made-up posting. The answer is also re-checked with `MatchSchema.safeParse`.
- Automated: AC-26.1 (the section appears on `/jobs` for a Worker). AC-26.2 creates a React Native posting and a matching React Native resume, then checks that the posting is recommended with a reason. It calls the real Gemini API and is skipped without the key.
- Last run (2026-11-29, local, with `GEMINI_API_KEY`): AC-26.1 and AC-26.2 passed. The dev log showed `gemini-3.6-flash` returning 503 "high demand" and the fallback model answering, which confirms the fallback path works.
- Edge cases, automated: AC-26.3 (a posting unrelated to the resume is not recommended); the guard is unit tested with made-up, repeated and extra references (`tests/unit/ai.test.ts`). A Worker with no resume, or no open postings, returns before Gemini is called.

**Limitations.** Only the newest 40 postings are considered, so older ones can't be recommended. Matching uses up to 3 resumes together and can't be pointed at one specific resume. The "Strong" and "Good" labels are the model's judgement, not a computed score.

**Privacy.** Resume content and the postal code go to Gemini. Postings are already public on the site. Results are cached in `sessionStorage` for 30 minutes, keyed by the user's email, and only successful results are cached. The cache stays in that browser tab's session and is never sent anywhere.

**Failure handling.** Shared handling above. Errors aren't cached, so the next visit tries again. "Recommendations could not be made right now" when the answer is blocked. The section shows the error with the refresh button.

---

## 3. AI cover letter (US-13, team-proposed)

> This feature was proposed by the team rather than listed in the guidelines, so it needs TA approval (section 3, Feature 6).

**Purpose.** Draft a cover letter for a specific posting from the Worker's own resume.

**Trigger and inputs.** On a job detail page, the Worker clicks **Generate cover letter**, picks one of their non-archived resumes, and generates. `generateCoverLetter(jobId, resumeId)` sends the posting (title, company, location, type, category, description), the Worker's first and last name for the signature, and the chosen resume (`resumeText()`). Only Workers can use it.

**Prompt (system instruction, summarized).** "You write cover letters for job seekers on CareerConnect…" The rules: use only facts from the resume and never invent employers, schools, dates, skills, numbers or achievements; if the resume is thin, write a shorter letter instead of padding; connect real experience to the posting; name the job title and company in the first paragraph; 200 to 400 words in plain text with no markdown and no placeholders such as `[Your Address]`; reply with the letter only. The full text is `COVER_LETTER_SYSTEM_PROMPT` in `App/src/lib/ai/prompts.ts`.

**Expected output.** Plain text: one letter that the Worker can edit in a textarea and copy.

**Validation.**
- Automated: AC-13.1 (the job page offers the generator) and AC-13.2 (the generated letter mentions the job title, real Gemini call, skipped without the key).
- The UI tells the user that Gemini only uses what the resume says and that they should check the letter before sending it. The letter is editable, never sent automatically.
- Edge cases, automated: AC-13.3 (the letter uses the resume's real facts and adds no figures, placeholders or markdown), AC-13.4 (instructions written in the resume are not followed).

**Limitations.** The output is free text, so there is no schema check; the prompt rules are the only guard against invented details, which is why the user is asked to review the letter. One resume per letter.

**Failure handling.** Shared handling above, plus "A cover letter could not be written for this posting" when the answer is blocked, and specific messages when the user isn't a Worker, the posting is gone, or no resume was chosen.

---

## Validation and monitoring across the three features

| Level | What it checks | Where |
|---|---|---|
| Unit tests (every push) | Model fallback, time limits, blocked and empty answers, error messages, both response schemas, the job matching guard, the prompt builders (tags around user content, description limit) | `App/tests/unit/ai.test.ts`, `prompts.test.ts`, `resume_text.test.ts` |
| Acceptance tests (every push, real Gemini) | Each feature end to end, plus the edge cases above | `App/tests/e2e/ai-suggestions.spec.ts`, `cover-letter.spec.ts` |
| Evaluation (manual CI run or `npm run test:ai-eval`) | 10 representative and edge-case inputs through the real prompts; checks the answer is relevant to the data and adds nothing unsupported (no numbers absent from the input, only given references, no forced matches) | `App/tests/ai-eval/ai.eval.ts`, report in `test-results/ai-eval/report.md` |

**Evaluation results.** First run (2026-11-30): 10 of 10 cases passed. Second run: 9 of 10; one cover letter came in at 144 words, under the 150-word check (accurate, but shorter than the prompt asks). Reading the outputs also showed a cover letter for a thin resume adding generic soft-skill claims ("strong analytical skills"), which the checks do not catch: a reason for the "check before sending" note in the UI.

**Monitoring.** Each request that falls back to another model is logged on the server. Gemini's free tier allows only a few requests per model per day; when it runs out, the features show "The free AI service is busy right now" and the acceptance tests check for that message and are reported as skipped instead of failed. The evaluation only runs on a manual CI run, so it does not use the daily quota on every push.
