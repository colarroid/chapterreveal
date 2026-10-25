-- How the transcriber hears each song: learned per church from services.
--
-- Songs in Yoruba, Igbo, Hausa or Pidgin come out of the English
-- transcriber as English-shaped nonsense, the same nonsense each time. While
-- a song is on screen, the Song Lyrics console keeps the finished lines
-- heard that the song's words don't explain (lib/songs/sounds.ts), with the
-- slide that was up, and indexes them beside the lyrics; the next time the
-- song is sung it's recognised from them. One row per church, song and line;
-- `services` counts the services the line came back in.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.song_sounds (
  church_id uuid not null references public.churches(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  slide integer not null default 0 check (slide >= 0),
  line text not null check (char_length(line) between 1 and 300),
  services integer not null default 1,
  last_service uuid,
  updated_at timestamptz not null default now(),
  primary key (church_id, song_id, line)
);
create index if not exists song_sounds_church on public.song_sounds(church_id, services desc);

alter table public.song_sounds enable row level security;
drop policy if exists "members read their song sounds" on public.song_sounds;
create policy "members read their song sounds" on public.song_sounds
  for select using (church_id = public.my_church_id());
drop policy if exists "members forget song sounds" on public.song_sounds;
create policy "members forget song sounds" on public.song_sounds
  for delete using (church_id = public.my_church_id());
-- Written through learn_song_sounds() below, not directly.
grant select, delete on public.song_sounds to authenticated;
grant all on public.song_sounds to service_role;

-- Keeps the lines heard for a song in one service: [{ "slide": 0, "line": "..." }, ...].
-- A line heard before counts one more service (once per service).
create or replace function public.learn_song_sounds(p_song uuid, p_service uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  church uuid := public.my_church_id();
  l record;
begin
  if church is null or jsonb_typeof(p_lines) <> 'array' then return; end if;
  if not exists (select 1 from services where id = p_service and church_id = church) then return; end if;
  if not exists (select 1 from songs where id = p_song) then return; end if;
  for l in
    select (x->>'slide')::integer as slide, left(x->>'line', 300) as line
    from jsonb_array_elements(p_lines) x
    where x ? 'line' and char_length(x->>'line') between 1 and 300
    limit 60
  loop
    insert into song_sounds (church_id, song_id, slide, line, last_service)
    values (church, p_song, greatest(coalesce(l.slide, 0), 0), l.line, p_service)
    on conflict (church_id, song_id, line) do update
      set services = case when song_sounds.last_service is distinct from p_service then song_sounds.services + 1 else song_sounds.services end,
          slide = excluded.slide,
          last_service = p_service,
          updated_at = now();
  end loop;
end;
$$;
revoke all on function public.learn_song_sounds(uuid, uuid, jsonb) from public, anon;
grant execute on function public.learn_song_sounds(uuid, uuid, jsonb) to authenticated;
