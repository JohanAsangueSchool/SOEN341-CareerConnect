-- Removes the data the acceptance tests (App/tests/e2e) leave in the shared
-- Supabase project. Run it in the Supabase SQL editor (it runs as the database
-- owner, so row security does not hide anything).
--
-- What the tests create, and what this removes:
--   * postings titled "[E2E] …" or with the company "E2E Test Company", with
--     their applications, saved jobs and notifications;
--   * resumes titled "[E2E] …", with the applications that used them;
--   * job alert categories named "[E2E] …";
--   * the accounts the sign-up tests register (e2e+<timestamp>@example.com),
--     with everything they own;
--   * notifications that mention an "[E2E]" title.
--
-- What it keeps:
--   * the two shared test accounts (E2E_WORKER_EMAIL, E2E_RECRUITER_EMAIL);
--   * the Worker's most recent application to one of the Recruiter's postings,
--     with that posting and resume: AC-09.1 and AC-10.1 read it, and no test
--     creates it first, so removing it would make CI fail;
--   * all real (non-test) data.
--
-- Files in Storage are not removed: Supabase only allows that through the
-- Storage API. The acceptance test setup already removes the files of the
-- resumes it deletes; any others can be deleted in Storage → resume-files.
--
-- Set the two shared test account emails below (the values of the
-- E2E_WORKER_EMAIL and E2E_RECRUITER_EMAIL secrets). Everything runs in one
-- transaction and ends with a report of what was removed; replace the final
-- COMMIT with ROLLBACK to preview without changing anything.

begin;

create temp table e2e_settings on commit drop as
select
    'worker@replace.me'::text    as worker_email,     -- E2E_WORKER_EMAIL
    'recruiter@replace.me'::text as recruiter_email;  -- E2E_RECRUITER_EMAIL

-- The baseline application the recruiter tests rely on, if there is one.
create temp table e2e_keep on commit drop as
select a.id as application_id, a.job_id, a.resume_id
from public.applications a
join public.jobs j on j.id = a.job_id
where a.user_id = (select id from auth.users where email = (select worker_email from e2e_settings))
  and j.recruiter_id = (select id from auth.users where email = (select recruiter_email from e2e_settings))
order by a.applied_at desc
limit 1;

create temp table e2e_users on commit drop as
select id from auth.users where email like 'e2e+%@example.com';

create temp table e2e_jobs on commit drop as
select id from public.jobs
where (title like '[E2E]%' or company = 'E2E Test Company' or recruiter_id in (select id from e2e_users))
  and id not in (select job_id from e2e_keep);

create temp table e2e_resumes on commit drop as
select id from public.resumes
where (title like '[E2E]%' or user_id in (select id from e2e_users))
  and id not in (select resume_id from e2e_keep where resume_id is not null);

create temp table cleanup_report (step text, rows_removed bigint) on commit drop;

with d as (
    delete from public.notifications n
    where n.user_id in (select id from e2e_users)
       or n.title like '%[E2E]%'
       or n.message like '%[E2E]%'
       or exists (select 1 from e2e_jobs j where n.link like '%' || j.id::text || '%')
    returning 1
)
insert into cleanup_report select 'notifications', count(*) from d;

with d as (
    delete from public.applications
    where (job_id in (select id from e2e_jobs)
        or resume_id in (select id from e2e_resumes)
        or user_id in (select id from e2e_users))
      and id not in (select application_id from e2e_keep)
    returning 1
)
insert into cleanup_report select 'applications', count(*) from d;

with d as (
    delete from public.saved_jobs
    where job_id in (select id from e2e_jobs) or user_id in (select id from e2e_users)
    returning 1
)
insert into cleanup_report select 'saved jobs', count(*) from d;

with d as (
    delete from public.favorite_candidates
    where candidate_id in (select id from e2e_users) or recruiter_id in (select id from e2e_users)
    returning 1
)
insert into cleanup_report select 'favorite candidates', count(*) from d;

with d as (
    delete from public.job_alert_preferences
    where category like '[E2E]%' or user_id in (select id from e2e_users)
    returning 1
)
insert into cleanup_report select 'job alert categories', count(*) from d;

with d as (
    delete from public.resumes where id in (select id from e2e_resumes) returning 1
)
insert into cleanup_report select 'resumes', count(*) from d;

with d as (
    delete from public.jobs where id in (select id from e2e_jobs) returning 1
)
insert into cleanup_report select 'postings', count(*) from d;

with d as (
    delete from public.profiles where id in (select id from e2e_users) returning 1
)
insert into cleanup_report select 'profiles of sign-up test accounts', count(*) from d;

with d as (
    delete from auth.users where id in (select id from e2e_users) returning 1
)
insert into cleanup_report select 'sign-up test accounts', count(*) from d;

insert into cleanup_report
select 'kept: baseline application for AC-09.1 / AC-10.1', count(*) from e2e_keep;

select * from cleanup_report;

commit;  -- or ROLLBACK to preview only
