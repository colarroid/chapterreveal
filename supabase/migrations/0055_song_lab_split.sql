-- 0055: splitting a Song Lab passage that holds more than one song (2026-10-27).
--
-- In the review dashboard an admin clicks the word where the next song
-- starts; this cuts the passage there. The first part keeps the passage's
-- suggestion; the rest becomes a new passage to review, with no song yet.
-- Times come from the words (each word in song_lab_segments.words has
-- start_s and end_s), so each part plays its own stretch of the audio.
--
-- Platform admins only, and only a passage not yet reviewed. Run after 0054.
-- Safe to re-run.

create or replace function public.song_lab_split(p_segment uuid, p_word integer)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  seg song_lab_segments%rowtype;
  n integer;
  first_words jsonb;
  rest_words jsonb;
  rest_start real;
  rest_part integer;
  new_id uuid;
begin
  perform public.assert_platform_admin();
  select * into seg from song_lab_segments where id = p_segment for update;
  if not found then
    raise exception 'No such passage.' using errcode = 'P0002';
  end if;
  if seg.status <> 'to_review' then
    raise exception 'Undo the review first, then split.' using errcode = 'P0001';
  end if;
  n := jsonb_array_length(seg.words);
  if p_word < 1 or p_word >= n then
    raise exception 'Pick a word after the first and before the end.' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(w order by i), '[]'::jsonb) into first_words from jsonb_array_elements(seg.words) with ordinality t(w, i) where i <= p_word;
  select coalesce(jsonb_agg(w order by i), '[]'::jsonb) into rest_words from jsonb_array_elements(seg.words) with ordinality t(w, i) where i > p_word;
  rest_start := (rest_words -> 0 ->> 'start_s')::real;
  -- The part playing when the rest starts (a passage can run across parts).
  select coalesce(max((p ->> 'n')::int), seg.part) into rest_part
    from song_lab_services l, jsonb_array_elements(l.parts) p
    where l.service_id = seg.service_id and (p ->> 'offset_s')::real <= rest_start + 0.5;

  update song_lab_segments set
    words = first_words,
    heard = (select string_agg(w ->> 'text', ' ' order by i) from jsonb_array_elements(first_words) with ordinality t(w, i)),
    end_s = (first_words -> -1 ->> 'end_s')::real,
    final_text = null
  where id = seg.id;

  insert into song_lab_segments (service_id, church_id, part, start_s, end_s, model, heard, words)
  values (
    seg.service_id, seg.church_id, rest_part, rest_start, seg.end_s, seg.model,
    (select string_agg(w ->> 'text', ' ' order by i) from jsonb_array_elements(rest_words) with ordinality t(w, i)),
    rest_words
  )
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.song_lab_split(uuid, integer) from public, anon;
grant execute on function public.song_lab_split(uuid, integer) to authenticated;
