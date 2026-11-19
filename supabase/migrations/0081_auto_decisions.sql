-- 0081: what Auto did with each reference it heard, and what the operator
-- did about it, kept with the service.
--
-- On 2026-11-18 Harvesting Faith's preacher named Isaiah 6:1-4 clearly and it
-- didn't go up, and nothing afterwards could say why: Auto off, Live off,
-- the operator just acted, a list being announced? Now each decision is a
-- row, written through the console's outbox like verses shown:
--   shown      Auto put it on the screen
--   preview    Auto put it in the preview, but Live was off
--   held       Auto let it pass (reason: operator, reading, list, repeat,
--              misheard, already-up)
--   card       not sure enough to go up by itself: a card for the operator
--   auto_off   heard while Auto was off
--   corrected  the operator replaced Auto's verse soon after (reason: what
--              they put up, or "cleared")
--   wrong      the operator pressed Wrong verse
-- The daily service report (api/cron/service-report) reads them.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.auto_decisions (
  id bigint generated always as identity primary key,
  client_id uuid unique,
  service_id uuid not null references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  at timestamptz not null default now(),
  -- "John 3:16"
  ref text not null check (char_length(ref) <= 60),
  -- explicit, followup, quote, paraphrase
  kind text check (char_length(kind) <= 20),
  confidence real,
  outcome text not null check (outcome in ('shown', 'preview', 'held', 'card', 'auto_off', 'corrected', 'wrong')),
  reason text check (char_length(reason) <= 60),
  -- The words it was heard in (the end of the line).
  heard text check (char_length(heard) <= 300)
);
create index if not exists auto_decisions_service on public.auto_decisions(service_id, at);

alter table public.auto_decisions enable row level security;

drop policy if exists "members read auto decisions" on public.auto_decisions;
create policy "members read auto decisions" on public.auto_decisions
  for select using (church_id = public.my_church_id() or public.is_platform_admin());

drop policy if exists "members log auto decisions" on public.auto_decisions;
create policy "members log auto decisions" on public.auto_decisions
  for insert with check (
    church_id = public.my_church_id()
    and exists (select 1 from public.services s where s.id = auto_decisions.service_id and s.church_id = auto_decisions.church_id)
  );

grant select, insert on public.auto_decisions to authenticated;
grant all on public.auto_decisions to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
