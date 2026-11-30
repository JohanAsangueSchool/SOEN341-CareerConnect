-- US-01 professional profile: city, field and bio on the account page
-- Applied to the shared Supabase project through the SQL Editor. Safe to re-run.

alter table public.profiles
    add column if not exists city  text not null default '',
    add column if not exists field text not null default '',
    add column if not exists bio   text not null default '';

-- Users edit their profile through column-level grants, so the new columns need their own grant
grant select, update (city, field, bio) on public.profiles to authenticated;