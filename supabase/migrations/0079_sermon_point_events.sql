-- 0079: what happened to each sermon point, kept with the service.
--
-- Points were only ever in the console: when one went wrong (Hope Nation,
-- 2026-11-15: "the mind is the leader or the foreigner of all your
-- actions", for "forerunner", waiting on its card until the media team
-- fixed it), nothing showed afterwards what was heard, what the AI made of
-- it, or what the media team changed. Now every
-- step is a row, written through the console's outbox like songs and verses:
--   heard     a numbered point heard; the signpost and the words after it
--   titled    the AI's answer: its title and whether it was sure, or why not
--   shown     put on screen, by Auto or the operator
--   edited    the operator changed the title
--   dismissed the operator removed it from the list
--   taken_back the preacher corrected the number ("five. No, four")
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.sermon_point_events (
  id bigint generated always as identity primary key,
  client_id uuid unique,
  service_id uuid not null references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('heard', 'titled', 'shown', 'edited', 'dismissed', 'taken_back')),
  -- "Point 2", "Pillar 3".
  label text not null check (char_length(label) <= 40),
  -- heard: a clear signpost ("Number one") or a plain phrase ("the first thing").
  strong boolean,
  -- heard: the signpost and the words after it, as sent to the AI.
  heard text check (char_length(heard) <= 1500),
  -- titled, shown, edited: the title.
  title text check (char_length(title) <= 120),
  -- titled: the AI was sure (it could go up by itself).
  sure boolean,
  -- titled with no title: why, in words ("AI said it isn't a point", "AI took too long").
  why text check (char_length(why) <= 40),
  -- shown: 'auto', 'operator', 'edited' (shown again after an edit) or 'live_on'.
  how text check (char_length(how) <= 20)
);
create index if not exists sermon_point_events_service on public.sermon_point_events(service_id, at);

alter table public.sermon_point_events enable row level security;

drop policy if exists "members read sermon point events" on public.sermon_point_events;
create policy "members read sermon point events" on public.sermon_point_events
  for select using (church_id = public.my_church_id() or public.is_platform_admin());

drop policy if exists "members log sermon point events" on public.sermon_point_events;
create policy "members log sermon point events" on public.sermon_point_events
  for insert with check (
    church_id = public.my_church_id()
    and exists (select 1 from public.services s where s.id = sermon_point_events.service_id and s.church_id = sermon_point_events.church_id)
  );

grant select, insert on public.sermon_point_events to authenticated;
grant all on public.sermon_point_events to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
