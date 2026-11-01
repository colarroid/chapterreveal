-- Service reviews from real numbers (2026-10-30, after Habitat's midweek
-- service lost half an hour with no record of why):
--   1. verses_shown.to_screen_ms: for a verse Auto put up, the time from the
--      reference being spoken to it being sent to the screens.
--   2. listening_gaps: stretches of a service when nothing was being heard,
--      and why: the transcription connection dropped ('connection'), or the
--      service was ended and started again ('restarted').

alter table public.verses_shown add column if not exists to_screen_ms integer
  check (to_screen_ms is null or to_screen_ms between 0 and 600000);

create table if not exists public.listening_gaps (
  id bigint generated always as identity primary key,
  client_id uuid unique,
  service_id uuid not null references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  reason text not null check (reason in ('connection', 'restarted')),
  check (ended_at >= started_at)
);
create index if not exists listening_gaps_service on public.listening_gaps(service_id, started_at);

alter table public.listening_gaps enable row level security;

drop policy if exists "members read listening gaps" on public.listening_gaps;
create policy "members read listening gaps" on public.listening_gaps
  for select using (church_id = public.my_church_id());

drop policy if exists "members log listening gaps" on public.listening_gaps;
create policy "members log listening gaps" on public.listening_gaps
  for insert with check (
    church_id = public.my_church_id()
    and exists (select 1 from public.services s where s.id = listening_gaps.service_id and s.church_id = listening_gaps.church_id)
  );

-- New tables aren't open to the Data API by themselves any more (from
-- 2026-10-30): grant them explicitly. Row access is still the policies above.
grant select on public.listening_gaps to anon;
grant select, insert, update, delete on public.listening_gaps to authenticated, service_role;
grant usage, select on sequence public.listening_gaps_id_seq to authenticated, service_role;
