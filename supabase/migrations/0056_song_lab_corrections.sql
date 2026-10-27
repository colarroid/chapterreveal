-- 0056: Song Lab's correction memory (2026-10-27).
--
-- When an admin corrects the words of a passage in the review dashboard,
-- Song Lab (RASL) lines up what it heard with the correction and keeps each
-- fix here ("cane" -> "king", "oh mima" -> "omemma"), with how many times
-- it was seen. On later services it fixes those words before review (when
-- seen at least twice, or when the fix is in the matched song's lyrics), and
-- passes the corrected words to the speech model as hints. A wrong fix can be
-- removed from the dashboard's Accuracy page.
--
-- All languages together for now; per language once Song Lab detects the
-- language of each passage (docs/spec.md, section 6).
--
-- Platform admins read and remove; Song Lab writes with the service role.
-- Run after 0055. Safe to re-run.

create table if not exists public.song_lab_corrections (
  id bigint generated always as identity primary key,
  -- Normalised words: lower case, no punctuation, space-separated.
  heard text not null check (char_length(heard) between 1 and 200),
  corrected text not null check (char_length(corrected) between 1 and 200),
  times integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (heard, corrected)
);

alter table public.song_lab_corrections enable row level security;
drop policy if exists "admins read song lab corrections" on public.song_lab_corrections;
create policy "admins read song lab corrections" on public.song_lab_corrections for select using (public.is_platform_admin());
drop policy if exists "admins remove song lab corrections" on public.song_lab_corrections;
create policy "admins remove song lab corrections" on public.song_lab_corrections for delete using (public.is_platform_admin());

grant select, delete on public.song_lab_corrections to authenticated;
grant select, insert, update, delete on public.song_lab_corrections to service_role;
grant usage, select on sequence public.song_lab_corrections_id_seq to service_role;

-- On each passage: when its corrections were learned, and the fixes Song Lab
-- made to it before review ([{"heard": "cane", "corrected": "king"}]).
alter table public.song_lab_segments add column if not exists learned_at timestamptz;
alter table public.song_lab_segments add column if not exists auto_corrected jsonb;
