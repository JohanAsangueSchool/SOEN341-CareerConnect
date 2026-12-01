-- Realistic data for the final demonstration. Run it in the Supabase SQL editor
-- (after cleanup_acceptance_test_data.sql if you want the test data gone first).
--
-- Creates six demo accounts, all with the password  DemoPass2026!
--
--   Recruiters  claire.dubois@example.com    Northwind Apps (software)
--               marc.tremblay@example.com    Maple Analytics (data and finance)
--   Job seekers amira.haddad@example.com     software engineering student
--               lucas.martin@example.com     data science student
--               sofia.nguyen@example.com     UX design student
--               noah.gagnon@example.com      accounting graduate
--
-- and for them: 10 postings (open, closed and draft, some closing in the next
-- days; archive one live during the demo), resumes with education, experience, skills and projects,
-- applications at every status spread over the last 30 days, saved jobs, job
-- alerts and favorite candidates. Applications are inserted as "Applied" and
-- then moved through their statuses, so the database triggers create the same
-- notifications the app would (new application, status changes, new jobs in a
-- job alert category).
--
-- Safe to run twice: existing accounts, postings, resumes and applications are
-- reused, not duplicated. Every posting is from a made-up company.

-- Creates an email/password account, or returns the existing one, and fills
-- in its profile. The sign-up form sends the same user metadata.
create or replace function pg_temp.demo_user(
    p_email text, p_first text, p_last text, p_type text, p_phone text,
    p_postal text, p_city text, p_field text, p_bio text
) returns uuid
language plpgsql as $$
declare
    uid uuid;
begin
    select id into uid from auth.users where email = p_email;

    if uid is null then
        uid := gen_random_uuid();
        insert into auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
            confirmation_token, email_change, email_change_token_new, recovery_token
        ) values (
            '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
            p_email, extensions.crypt('DemoPass2026!', extensions.gen_salt('bf')), now(),
            '{"provider": "email", "providers": ["email"]}',
            jsonb_build_object('first_name', p_first, 'last_name', p_last, 'account_type', p_type,
                               'phone', p_phone, 'postal_code', p_postal),
            now() - interval '35 days', now(), '', '', '', ''
        );
        insert into auth.identities (
            id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
        ) values (
            gen_random_uuid(), uid, uid::text,
            jsonb_build_object('sub', uid::text, 'email', p_email, 'email_verified', true),
            'email', now(), now(), now()
        );
    end if;

    -- The sign-up trigger normally creates the profile; this also covers the
    -- professional profile fields (city, field, bio).
    insert into public.profiles (id, first_name, last_name, email, phone, postal_code, account_type, city, field, bio)
    values (uid, p_first, p_last, p_email, p_phone, p_postal, p_type, p_city, p_field, p_bio)
    on conflict (id) do update set
        first_name = excluded.first_name, last_name = excluded.last_name, email = excluded.email,
        phone = excluded.phone, postal_code = excluded.postal_code, account_type = excluded.account_type,
        city = excluded.city, field = excluded.field, bio = excluded.bio;

    return uid;
end;
$$;

-- Creates a posting unless the recruiter already has one with that title.
create or replace function pg_temp.demo_job(
    p_recruiter uuid, p_title text, p_company text, p_location text, p_category text,
    p_type text, p_min int, p_max int, p_status text, p_deadline date, p_days_ago int, p_description text
) returns uuid
language plpgsql as $$
declare
    jid uuid;
begin
    select id into jid from public.jobs where recruiter_id = p_recruiter and title = p_title;
    if jid is null then
        insert into public.jobs (recruiter_id, title, company, location, category, job_type,
                                 salary_min, salary_max, status, application_deadline, description, created_at)
        values (p_recruiter, p_title, p_company, p_location, p_category, p_type,
                p_min, p_max, p_status, p_deadline, p_description, now() - make_interval(days => p_days_ago))
        returning id into jid;
    end if;
    return jid;
end;
$$;

-- Creates a resume unless the user already has one with that title.
create or replace function pg_temp.demo_resume(
    p_user uuid, p_title text, p_summary text,
    p_education jsonb, p_experience jsonb, p_skills jsonb, p_projects jsonb
) returns uuid
language plpgsql as $$
declare
    rid uuid;
begin
    select id into rid from public.resumes where user_id = p_user and title = p_title;
    if rid is null then
        insert into public.resumes (user_id, title, summary, status, education, experience, skills, projects, updated_at)
        values (p_user, p_title, p_summary, 'Active', p_education, p_experience, p_skills, p_projects, now() - interval '20 days')
        returning id into rid;
    end if;
    return rid;
end;
$$;

-- Applies (status Applied, at the given time), then moves the application to
-- its final status through an update, as a recruiter would.
create or replace function pg_temp.demo_apply(
    p_user uuid, p_job uuid, p_resume uuid, p_days_ago int, p_status text
) returns void
language plpgsql as $$
declare
    aid uuid;
begin
    select id into aid from public.applications where user_id = p_user and job_id = p_job;
    if aid is null then
        insert into public.applications (user_id, job_id, resume_id, status, applied_at)
        values (p_user, p_job, p_resume, 'Applied', now() - make_interval(days => p_days_ago, hours => (p_days_ago * 7) % 9))
        returning id into aid;
    end if;
    if p_status <> 'Applied' then
        update public.applications set status = p_status where id = aid and status <> p_status;
    end if;
end;
$$;

do $$
declare
    claire uuid; marc uuid; amira uuid; lucas uuid; sofia uuid; noah uuid;
    j_frontend uuid; j_mobile uuid; j_backend uuid; j_qa uuid; j_ux uuid; j_draft uuid;
    j_data uuid; j_ml uuid; j_accountant uuid; j_bi_closed uuid;
    r_amira uuid; r_lucas uuid; r_sofia uuid; r_noah uuid;
begin
    -- Accounts --------------------------------------------------------------
    claire := pg_temp.demo_user('claire.dubois@example.com', 'Claire', 'Dubois', 'Recruiter', '514-555-0142', 'H2X 1Y4',
        'Montreal', 'Talent acquisition', 'Talent acquisition lead at Northwind Apps, hiring developers and designers for our customer portal.');
    marc := pg_temp.demo_user('marc.tremblay@example.com', 'Marc', 'Tremblay', 'Recruiter', '438-555-0177', 'H3B 2E7',
        'Montreal', 'Recruitment', 'Recruiter at Maple Analytics for data, analytics and finance roles.');
    amira := pg_temp.demo_user('amira.haddad@example.com', 'Amira', 'Haddad', 'Worker', '514-555-0118', 'H3G 1M8',
        'Montreal', 'Software engineering', 'Third-year software engineering student who enjoys building web and mobile apps with React and TypeScript.');
    lucas := pg_temp.demo_user('lucas.martin@example.com', 'Lucas', 'Martin', 'Worker', '514-555-0163', 'H3A 0G4',
        'Montreal', 'Data science', 'Data science student interested in analytics, machine learning and clear dashboards.');
    sofia := pg_temp.demo_user('sofia.nguyen@example.com', 'Sofia', 'Nguyen', 'Worker', '438-555-0129', 'H2T 1S6',
        'Montreal', 'UX design', 'Design student focused on user research, accessibility and prototyping.');
    noah := pg_temp.demo_user('noah.gagnon@example.com', 'Noah', 'Gagnon', 'Worker', '450-555-0185', 'J4K 2T5',
        'Longueuil', 'Accounting', 'Recent accounting graduate preparing for the CPA, with two years of bookkeeping experience.');

    -- Job alerts first, so the new postings below create alert notifications.
    insert into public.job_alert_preferences (user_id, category)
    select u, c from (values (amira, 'Software Engineering'), (lucas, 'Data'), (sofia, 'Design')) v(u, c)
    where not exists (select 1 from public.job_alert_preferences p where p.user_id = v.u and p.category = v.c);

    -- Postings --------------------------------------------------------------
    j_frontend := pg_temp.demo_job(claire, 'Frontend Developer Intern', 'Northwind Apps', 'Montreal', 'Software Engineering',
        'Internship', 22, 28, 'Open', current_date + 21, 26,
        'Join the customer portal team for a 4-month internship. You will build pages in React and TypeScript, write tests, and take part in code reviews. Experience with React from courses or projects is enough; Git is a must.');
    j_mobile := pg_temp.demo_job(claire, 'React Native Developer', 'Northwind Apps', 'Montreal (hybrid)', 'Software Engineering',
        'Full-time', 68000, 82000, 'Open', current_date + 2, 20,
        'Build and maintain our iOS and Android app with React Native and TypeScript. You will work with designers on new features and with the backend team on our REST APIs.');
    j_backend := pg_temp.demo_job(claire, 'Backend Developer Intern', 'Northwind Apps', 'Remote', 'Software Engineering',
        'Internship', 24, 30, 'Open', current_date + 14, 15,
        'Help design REST APIs with Node.js and TypeScript on PostgreSQL. You will write endpoints, database migrations and unit tests.');
    j_qa := pg_temp.demo_job(claire, 'QA Automation Tester', 'Northwind Apps', 'Montreal', 'Software Engineering',
        'Contract', 30, 38, 'Open', null, 9,
        'Six-month contract to extend our Playwright end-to-end tests and run them in GitHub Actions.');
    j_ux := pg_temp.demo_job(claire, 'UX Designer', 'Northwind Apps', 'Montreal (hybrid)', 'Design',
        'Full-time', 60000, 72000, 'Open', current_date + 10, 12,
        'Lead user research and turn it into wireframes and prototypes in Figma for the customer portal. A portfolio with accessible designs is required.');
    j_draft := pg_temp.demo_job(claire, 'DevOps Engineer', 'Northwind Apps', 'Montreal', 'Software Engineering',
        'Full-time', 85000, 100000, 'Draft', null, 1,
        'Draft posting: CI/CD pipelines, cloud infrastructure and monitoring.');
    j_data := pg_temp.demo_job(marc, 'Data Analyst Intern', 'Maple Analytics', 'Montreal', 'Data',
        'Internship', 21, 26, 'Open', current_date + 3, 24,
        'Write SQL queries and Python scripts to build weekly sales reports and dashboards for our retail clients.');
    j_ml := pg_temp.demo_job(marc, 'Junior Machine Learning Engineer', 'Maple Analytics', 'Montreal (hybrid)', 'Data',
        'Full-time', 70000, 85000, 'Open', current_date + 30, 18,
        'Train and evaluate forecasting models in Python (pandas, scikit-learn) and help put them in production.');
    j_accountant := pg_temp.demo_job(marc, 'Junior Accountant', 'Maple Analytics', 'Montreal', 'Finance',
        'Full-time', 52000, 60000, 'Open', current_date + 7, 16,
        'Prepare month-end closing entries and reconciliations. Progress toward the CPA designation is an asset.');
    j_bi_closed := pg_temp.demo_job(marc, 'Business Intelligence Intern (Fall)', 'Maple Analytics', 'Montreal', 'Data',
        'Internship', 20, 24, 'Closed', current_date - 5, 40,
        'Fall internship building Power BI dashboards. Applications are closed.');

    -- Resumes ---------------------------------------------------------------
    r_amira := pg_temp.demo_resume(amira, 'Software Developer Resume',
        'Software engineering student building web and mobile apps with React, React Native and TypeScript.',
        '[{"establishment": "Concordia University", "program": "BEng Software Engineering", "startMonth": "2023-09-01T00:00:00.000Z", "description": "GPA 3.7. Courses: data structures, databases, software process."}]',
        '[{"establishment": "Lumen Labs", "position": "Web Developer Intern", "startMonth": "2025-05-01T00:00:00.000Z", "endMonth": "2025-08-01T00:00:00.000Z", "description": "Built a React dashboard used by the support team and cut its load time by a third."}]',
        '[{"name": "React", "description": "3 years"}, {"name": "TypeScript", "description": ""}, {"name": "React Native", "description": ""}, {"name": "Git", "description": ""}]',
        '[{"title": "Study Buddy", "link": "https://github.com/example/study-buddy", "description": "Flashcard app for classmates, built with React Native."}]');
    r_lucas := pg_temp.demo_resume(lucas, 'Data Science Resume',
        'Data science student who turns data into reports and simple models with Python and SQL.',
        '[{"establishment": "McGill University", "program": "BSc Computer Science and Statistics", "startMonth": "2022-09-01T00:00:00.000Z", "description": ""}]',
        '[{"establishment": "Rivière Retail", "position": "Data Analyst Intern", "startMonth": "2025-01-01T00:00:00.000Z", "endMonth": "2025-04-01T00:00:00.000Z", "description": "Automated weekly sales reports with Python and SQL."}]',
        '[{"name": "Python", "description": "pandas, scikit-learn"}, {"name": "SQL", "description": "PostgreSQL"}, {"name": "Power BI", "description": ""}]',
        '[{"title": "Bike-share demand forecast", "link": "", "description": "Predicted station demand from weather data."}]');
    r_sofia := pg_temp.demo_resume(sofia, 'UX Design Resume',
        'Design student focused on user research, accessible interfaces and Figma prototypes.',
        '[{"establishment": "Université du Québec à Montréal", "program": "BA Interactive Media Design", "startMonth": "2022-09-01T00:00:00.000Z", "description": ""}]',
        '[{"establishment": "Atelier Pixel", "position": "UX Research Assistant", "startMonth": "2024-06-01T00:00:00.000Z", "description": "Ran usability tests and turned the findings into wireframes."}]',
        '[{"name": "Figma", "description": ""}, {"name": "User research", "description": ""}, {"name": "Accessibility (WCAG)", "description": ""}]',
        '[]');
    r_noah := pg_temp.demo_resume(noah, 'Accounting Resume',
        'Accounting graduate with two years of bookkeeping experience, preparing for the CPA.',
        '[{"establishment": "HEC Montréal", "program": "BBA Accounting", "startMonth": "2020-09-01T00:00:00.000Z", "endMonth": "2024-05-01T00:00:00.000Z", "description": ""}]',
        '[{"establishment": "Gagnon & Fils", "position": "Bookkeeper", "startMonth": "2024-06-01T00:00:00.000Z", "description": "Month-end closing and bank reconciliations for 12 small businesses."}]',
        '[{"name": "Excel", "description": ""}, {"name": "QuickBooks", "description": ""}]',
        '[]');

    -- Applications: every status, spread over the last 30 days ---------------
    perform pg_temp.demo_apply(amira, j_frontend, r_amira, 24, 'Interview');
    perform pg_temp.demo_apply(amira, j_backend, r_amira, 12, 'Under Review');
    perform pg_temp.demo_apply(amira, j_qa, r_amira, 6, 'Applied');
    perform pg_temp.demo_apply(amira, j_data, r_amira, 20, 'Rejected');
    perform pg_temp.demo_apply(lucas, j_data, r_lucas, 22, 'Offered');
    perform pg_temp.demo_apply(lucas, j_ml, r_lucas, 9, 'Interview');
    perform pg_temp.demo_apply(lucas, j_backend, r_lucas, 3, 'Applied');
    perform pg_temp.demo_apply(sofia, j_ux, r_sofia, 8, 'Under Review');
    perform pg_temp.demo_apply(sofia, j_frontend, r_sofia, 14, 'Rejected');
    perform pg_temp.demo_apply(noah, j_accountant, r_noah, 11, 'Interview');
    perform pg_temp.demo_apply(noah, j_bi_closed, r_noah, 29, 'Rejected');
    perform pg_temp.demo_apply(noah, j_data, r_noah, 1, 'Applied');

    -- Saved jobs: two close within 3 days, so deadline reminders appear when
    -- the job seeker opens Notifications.
    insert into public.saved_jobs (user_id, job_id, created_at)
    select u, j, now() - interval '4 days'
    from (values (amira, j_mobile), (amira, j_ux), (lucas, j_accountant), (sofia, j_mobile), (noah, j_data)) v(u, j)
    where not exists (select 1 from public.saved_jobs s where s.user_id = v.u and s.job_id = v.j);

    -- Favorite candidates.
    insert into public.favorite_candidates (recruiter_id, candidate_id)
    select r, c from (values (claire, amira), (claire, sofia), (marc, lucas)) v(r, c)
    where not exists (select 1 from public.favorite_candidates f where f.recruiter_id = v.r and f.candidate_id = v.c);
end;
$$;

-- What was created, per account.
select p.email, p.account_type,
       (select count(*) from public.jobs j where j.recruiter_id = p.id) as postings,
       (select count(*) from public.resumes r where r.user_id = p.id) as resumes,
       (select count(*) from public.applications a where a.user_id = p.id) as applications,
       (select count(*) from public.notifications n where n.user_id = p.id) as notifications
from public.profiles p
where p.email like '%@example.com' and p.email not like 'e2e+%'
order by p.account_type, p.email;
