-- scout-iq: user profiles (the saved FPL team ID) and usage events.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- Row-level security: a signed-in user can read and change only their own profile, and can only
-- add events for themselves. Nobody can read events through the API; count them in the dashboard
-- (the SQL editor bypasses row-level security). Deleting a user deletes their rows (on delete cascade).

-- ---- profiles ------------------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  fpl_team_id integer check (fpl_team_id > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users create their own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

create or replace function public.touch_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---- events --------------------------------------------------------------------------------
-- One row per team analysis, written by the API with the user's own sign-in token.

create table if not exists public.events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('team_analysis')),
  gameweek   integer check (gameweek between 1 and 38),
  source     text check (source in ('fpl', 'manual')),
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;

create policy "Users add their own events" on public.events
  for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.events from anon, authenticated;
grant insert on public.events to authenticated;

create index if not exists events_created_at on public.events (created_at);
create index if not exists events_user_created on public.events (user_id, created_at);

-- ---- the numbers (run these in the SQL editor) -----------------------------------------------
-- Registered users:      select count(*) from auth.users;
-- Weekly active users:   select count(distinct user_id) from public.events where created_at > now() - interval '7 days';
-- Analyses per gameweek: select gameweek, count(*), count(distinct user_id) from public.events group by 1 order by 1;
