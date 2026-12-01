# Contribution Log — Sprint 4

**Team Member:** Johan Asangue Tchoupa (40308923), [@JohanAsangueSchool](https://github.com/JohanAsangueSchool)

## Task 4.1: Static Analysis in CI (Section 5.3)

**Purpose**

Software quality. Use static analysis tools in the CI pipeline, then document and fix what they find.

**Contributions**

- Added SonarSource's rules (`eslint-plugin-sonarjs`) to ESLint. Errors fail the build, and every run uploads an HTML report.
- Added a duplicate code check (jscpd), which fails above 5% duplication, and a CodeQL workflow for security analysis.
- Added a type check step to CI, and moved CI to Node 22.
- Fixed the first 41 findings, tracked as SA-01 to SA-08: nested ternaries, nested template literals, regexes, a hook dependency and test smells. Accepted 13 three-state page renders as warnings.
- Fixed four bugs found during review: projects without a link could not be saved, four server actions did not validate their input, saves on another user's row reported success, and replacing a resume file could delete the file still in use.
- Added unit tests for the fixes, and merged `main` into the pull request twice.

**Links**

- Pull request: [#110 Feature/static analysis ai validation](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/110)
- Issues: [#75 Static analysis in CI](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/issues/75), [#76 to #83 SA-01 to SA-08](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/issues/75)

**Time Spent**

7h

**Responsible Person:** Johan Asangue Tchoupa

## Task 4.2: Notifications and Analytics Dashboards (Feature 5)

**Purpose**

Feature development. Give job seekers and recruiters an analytics dashboard on their home page.

**Contributions**

- Job seeker home page: application totals, applications in the past 7 days, interviews, offers and response rate, a status breakdown, and an activity chart of the last 30 days.
- Showed the next saved jobs closing soon, labelled "Today", "Tomorrow" or the date.
- Recruiter home page: status breakdown and activity for the applications received, and the open postings closing in the next 7 days with their number of applications.
- Added the reusable `StatusBreakdownCard` and `ActivityChartCard` components, and the calculations in `utils/home.ts` and `utils/dashboard.ts`.
- Reworked the application history page and updated the acceptance tests affected by the new home page.

**Links**

- Pull request: [#72 dashboard analytics](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/pull/72)
- Commit: 5a1ac642774e40a800df609b6e5ad493de37f8c1
- Issues: [#49 US-20: Application History Dashboard](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/issues/49), [#50 US-21: Application Analytics](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/issues/50)

**Time Spent**

5h

**Responsible Person:** Johan Asangue Tchoupa
