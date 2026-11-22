-- Announcements: long text scrolling across a band on the screens (a
-- ticker), at the top or bottom of the projector and, if chosen, on the
-- livestream lower third, over whatever else is showing. A church keeps its
-- announcements (the words and how the band looks, lib/live/ticker.ts) and
-- puts one up at a time.
--
-- The one up is kept beside the screen's slide (screens.ticker), so a slide
-- going up or coming down leaves it running, and a projector that reloads
-- picks it straight back up. Null: none up.
--
-- Run after 0088. Safe to run again.

alter table public.screens add column if not exists ticker jsonb;
alter table public.screens drop constraint if exists screens_ticker_size;
alter table public.screens add constraint screens_ticker_size check (ticker is null or octet_length(ticker::text) <= 8000);

-- What the output page reads (anyone with the link): the slide, and the ticker.
create or replace function public.screen_state(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('payload', payload, 'ticker', ticker) from screens where token = p_token
$$;
grant execute on function public.screen_state(text) to anon, authenticated;

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  text text not null default '' check (char_length(text) <= 2000),
  look jsonb not null default '{}'::jsonb check (octet_length(look::text) <= 4000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists announcements_church on public.announcements(church_id, updated_at desc);

alter table public.announcements enable row level security;
drop policy if exists "members see announcements" on public.announcements;
drop policy if exists "members add announcements" on public.announcements;
drop policy if exists "members change announcements" on public.announcements;
drop policy if exists "members remove announcements" on public.announcements;
-- The whole media team, as with slides.
create policy "members see announcements" on public.announcements
  for select using (church_id = public.my_church_id());
create policy "members add announcements" on public.announcements
  for insert with check (church_id = public.my_church_id());
create policy "members change announcements" on public.announcements
  for update using (church_id = public.my_church_id()) with check (church_id = public.my_church_id());
create policy "members remove announcements" on public.announcements
  for delete using (church_id = public.my_church_id());
