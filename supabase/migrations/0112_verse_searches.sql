-- Verse searches typed during a service (2026-12-07, after a pastor asked
-- twice for a phrase in a book chapter and the search box found nothing):
-- searches by words, and what they found, so the after-service check sees
-- the ones that came back empty. A reference typed ("John 3 16") isn't kept.

create table if not exists public.verse_searches (
  id bigint generated always as identity primary key,
  client_id uuid unique,
  service_id uuid not null references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  at timestamptz not null default now(),
  query text not null check (char_length(query) <= 200),
  found integer not null check (found >= 0),
  picked text check (picked is null or char_length(picked) <= 60)
);
create index if not exists verse_searches_service on public.verse_searches(service_id, at);

alter table public.verse_searches enable row level security;

drop policy if exists "members read verse searches" on public.verse_searches;
create policy "members read verse searches" on public.verse_searches
  for select using (church_id = public.my_church_id());

drop policy if exists "members log verse searches" on public.verse_searches;
create policy "members log verse searches" on public.verse_searches
  for insert with check (
    church_id = public.my_church_id()
    and exists (select 1 from public.services s where s.id = verse_searches.service_id and s.church_id = verse_searches.church_id)
  );

grant select, insert on public.verse_searches to authenticated;
grant all on public.verse_searches to service_role;
grant usage, select on sequence public.verse_searches_id_seq to authenticated, service_role;
