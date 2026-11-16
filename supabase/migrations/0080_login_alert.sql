-- 0080: an hourly check of sign-ins, emailed to ReedArk's owner when
-- something's wrong (api/cron/login-alert). On 15 November 2026 a browser
-- stuck sending a dead sign-in got a shared mobile address blocked, and
-- churches couldn't sign in until one of them said so.
--
-- The database calls the check every hour (pg_cron and pg_net), whatever the
-- Vercel plan. ops_state keeps when it last ran and which alerts were sent,
-- for the server only.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create extension if not exists pg_net with schema extensions;

create table if not exists public.ops_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.ops_state enable row level security;
revoke all on public.ops_state from anon, authenticated;
grant all on public.ops_state to service_role;

select cron.unschedule('login-alert') where exists (select 1 from cron.job where jobname = 'login-alert');
select cron.schedule('login-alert', '41 * * * *', $$select net.http_get('https://reedark.com/api/cron/login-alert', timeout_milliseconds := 30000)$$);
