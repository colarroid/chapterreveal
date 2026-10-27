-- 0058: Song Lab feeds what it learns into live detection (2026-10-27).
--
-- The Song Lyrics console learns two things about each song during live
-- services: how the transcriber hears it (song_sounds, 0040: the lines its
-- lyrics don't explain, which is how songs in Yoruba, Igbo or Pidgin are
-- recognised) and the order the church sings it in (song_performances,
-- 0031/0037). Song Lab (RASL) learns the same from worship recordings once
-- an admin has confirmed which song a passage is, and adds it here through
-- this function, for that church:
--   - the lines go into song_sounds as if heard live (a line seen before
--     counts one more service);
--   - the sung order is added only when the live console didn't record that
--     song for that service: Song Lab fills gaps, never overwrites.
--
-- Song Lab only (service role). Run after 0057. Safe to re-run.

create or replace function public.song_lab_feed(p_church uuid, p_song uuid, p_service uuid, p_lines jsonb, p_slides integer[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s songs%rowtype;
  l record;
begin
  select * into s from songs where id = p_song;
  if not found or not exists (select 1 from services where id = p_service and church_id = p_church) then
    return;
  end if;

  -- How the song is heard (same rules as learn_song_sounds, 0040).
  if jsonb_typeof(p_lines) = 'array' then
    for l in
      select (x->>'slide')::integer as slide, left(x->>'line', 300) as line
      from jsonb_array_elements(p_lines) x
      where x ? 'line' and char_length(x->>'line') between 1 and 300
      limit 60
    loop
      insert into song_sounds (church_id, song_id, slide, line, last_service)
      values (p_church, p_song, greatest(coalesce(l.slide, 0), 0), l.line, p_service)
      on conflict (church_id, song_id, line) do update
        set services = case when song_sounds.last_service is distinct from p_service then song_sounds.services + 1 else song_sounds.services end,
            slide = excluded.slide,
            last_service = p_service,
            updated_at = now();
    end loop;
  end if;

  -- The sung order (same rules as record_performance, 0037): the library's
  -- words only (slide numbers line up), and never over a live recording.
  if p_slides is not null
    and cardinality(p_slides) between 1 and 200
    and exists (select 1 from church_songs where church_id = p_church and song_id = p_song and slides is null)
    and not exists (select 1 from unnest(p_slides) x where x < 0 or x >= jsonb_array_length(s.slides)) then
    insert into song_performances (song_id, church_id, service_id, slides)
    values (p_song, p_church, p_service, p_slides)
    on conflict (song_id, church_id, service_id) do nothing;
  end if;
end;
$$;
revoke all on function public.song_lab_feed(uuid, uuid, uuid, jsonb, integer[]) from public, anon, authenticated;
grant execute on function public.song_lab_feed(uuid, uuid, uuid, jsonb, integer[]) to service_role;
