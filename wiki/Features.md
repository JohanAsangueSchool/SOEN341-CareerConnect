# Features

Each feature links to its user stories (issues) and is covered by acceptance tests in `App/tests/e2e`; the results are written onto each story's issue by CI.

## User management

| Feature | Stories |
|---|---|
| Sign up and sign in as a Worker (job seeker) or Recruiter, with sessions handled by Supabase Auth | — |
| Profile with picture, city, field and bio | US-01 |
| Resumes: create on the site, upload a PDF or Word file, replace or delete it | US-02 |

## Job search and applications

| Feature | Stories |
|---|---|
| Search and filter postings by keyword, location, category and job type | US-03 |
| Posting details page | US-16 |
| Apply with one of your resumes, with a confirmation | US-05 |
| Track each application: Applied, Under Review, Interview, Offered, Rejected | US-06 |
| Application history | US-20 |
| Save postings for later | US-04 |

## Recruiter features

| Feature | Stories |
|---|---|
| Create, edit, archive and restore postings | US-08, US-18 |
| Recruiter dashboard with each posting's applications | US-17 |
| Filter applications by status and date, open each applicant's profile and resume | US-09, US-19 |
| Update an application's status | US-10 |
| Search candidates and keep favorites | US-14, US-15 |

## Notifications and analytics

| Feature | Stories |
|---|---|
| In-app notifications: status changes, interview invitations, new applications, new jobs in chosen fields | US-07, US-11, US-22, US-24 |
| Reminders for saved jobs and postings whose deadline is close | US-12, US-23 |
| Dashboards: totals, response rate, status breakdown, applications over time, postings closing soon | US-20, US-21 |

## AI features (Google Gemini)

| Feature | Stories |
|---|---|
| AI resume feedback: strengths and ranked suggestions, read from the uploaded PDF and the fields | US-25 |
| AI job matching: the open postings that best fit the Worker's resumes, with a reason for each | US-26 |
| AI cover letter generator (team-proposed): a letter for a posting written only from the chosen resume | US-13 |

Purpose, prompts, validation, limitations, privacy and failure handling for each: [`Documentation/AI_Features.md`](https://github.com/JohanAsangueSchool/SOEN341-CareerConnect/blob/main/Documentation/AI_Features.md).
