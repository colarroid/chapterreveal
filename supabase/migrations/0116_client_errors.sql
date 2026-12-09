-- Errors in churches' browsers (lib/ops/error-report.ts): until now only the
-- server's errors were seen, so a console that broke in a church's browser
-- went unnoticed unless someone wrote in. Each row is one error from one
-- page load (repeats counted, not stored again). Members add their own; only
-- the team reads them (service role), in the service check. The desktop app
-- will send the same rows (source 'desktop'). Kept 90 days.
--
-- Run after 0115. Safe to run again.

create table if not exists public.client_errors (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  source text not null default 'web' check (source in ('web', 'desktop')),
  build text check (char_length(build) <= 60),
  page text check (char_length(page) <= 200),
  kind text not null check (kind in ('error', 'rejection', 'render')),
  message text not null check (char_length(message) <= 500),
  stack text check (char_length(stack) <= 4000),
  times integer not null default 1 check (times between 1 and 10000),
  console jsonb check (octet_length(console::text) <= 2000),
  first_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists client_errors_created on public.client_errors(created_at desc);
create index if not exists client_errors_church on public.client_errors(church_id, created_at desc);

alter table public.client_errors enable row level security;
drop policy if exists "members add their errors" on public.client_errors;
create policy "members add their errors" on public.client_errors
  for insert with check (user_id = auth.uid() and church_id = public.my_church_id());

-- Kept 90 days.
select cron.unschedule('forget-client-errors') where exists (select 1 from cron.job where jobname = 'forget-client-errors');
select cron.schedule('forget-client-errors', '17 3 * * *', $$delete from public.client_errors where created_at < now() - interval '90 days'$$);
