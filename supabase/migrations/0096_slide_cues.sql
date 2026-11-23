-- 0096: slides that go up when something is said.
--
-- slide_moments: each time a slide is put on the screen during a service,
-- what was said in the minute and a half before it (the words the console
-- heard). This is what the church does by hand today ("they talk about the
-- offering, then the Giving slide goes up"), kept so cues can be suggested
-- from it and checked against it.
--
-- slide_cues: a slide and the moment it's for, in the church's own words
-- ("the offering, giving or tithes"). During a service the console sends the
-- latest words and the church's cues to the AI (api/slides/cue), which says
-- whether one of those moments is starting now: understood from the meaning,
-- not the exact words. A cue either suggests the slide (a card to press) or
-- puts it up by itself.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.slide_cues (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  slide_id uuid not null references public.slides(id) on delete cascade,
  -- The moment, as the church describes it.
  what text not null check (char_length(what) between 2 and 300),
  -- 'suggest': a card the operator presses. 'auto': it goes up by itself (when the AI is sure).
  mode text not null default 'suggest' check (mode in ('suggest', 'auto')),
  enabled boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slide_id)
);
create index if not exists slide_cues_church on public.slide_cues(church_id);

alter table public.slide_cues enable row level security;
drop policy if exists "members see cues" on public.slide_cues;
drop policy if exists "members add cues" on public.slide_cues;
drop policy if exists "members change cues" on public.slide_cues;
drop policy if exists "members remove cues" on public.slide_cues;
create policy "members see cues" on public.slide_cues
  for select using (church_id = public.my_church_id());
create policy "members add cues" on public.slide_cues
  for insert with check (church_id = public.my_church_id());
create policy "members change cues" on public.slide_cues
  for update using (church_id = public.my_church_id()) with check (church_id = public.my_church_id());
create policy "members remove cues" on public.slide_cues
  for delete using (church_id = public.my_church_id());
grant select, insert, update, delete on public.slide_cues to authenticated;

create table if not exists public.slide_moments (
  id bigint generated always as identity primary key,
  church_id uuid not null references public.churches(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade,
  slide_id uuid not null references public.slides(id) on delete cascade,
  deck_id uuid references public.slide_decks(id) on delete set null,
  shown_at timestamptz not null default now(),
  -- What was said just before it went up.
  said text not null default '' check (char_length(said) <= 4000),
  -- How it went up: by hand, from a cue's suggestion, or by a cue by itself.
  how text not null default 'hand' check (how in ('hand', 'suggested', 'auto')),
  cue_id uuid references public.slide_cues(id) on delete set null
);
create index if not exists slide_moments_slide on public.slide_moments(church_id, slide_id, shown_at desc);
create index if not exists slide_moments_service on public.slide_moments(service_id);

alter table public.slide_moments enable row level security;
drop policy if exists "members see moments" on public.slide_moments;
drop policy if exists "members add moments" on public.slide_moments;
create policy "members see moments" on public.slide_moments
  for select using (church_id = public.my_church_id());
create policy "members add moments" on public.slide_moments
  for insert with check (church_id = public.my_church_id());
grant select, insert on public.slide_moments to authenticated;
grant select, insert, update, delete on public.slide_moments, public.slide_cues to service_role;
