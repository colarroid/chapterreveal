-- The church's song list with when each song was added to it, so the Songs
-- console lists the newest first: a song pasted in landed in the middle of
-- an A-to-Z list and couldn't be found without searching (2026-12-14).
-- Titles and first lines only, never the words (as migration 0102).
drop function if exists public.church_song_list(uuid);
create function public.church_song_list(p_church uuid)
returns table (song_id uuid, title text, author text, first_line text, edited boolean, added_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select cs.song_id,
    coalesce(cs.title, s.title),
    coalesce(cs.author, s.author),
    coalesce(
      nullif(trim(split_part(coalesce((select string_agg(x->>'text', E'\n') from jsonb_array_elements(cs.slides) x), ''), E'\n', 1)), ''),
      s.first_line
    ),
    (cs.slides is not null or cs.title is not null),
    cs.added_at
  from church_songs cs
  join songs s on s.id = cs.song_id
  where cs.church_id = p_church
    and (p_church = public.my_church_id() or public.is_platform_admin())
  order by cs.song_id;
$$;
revoke all on function public.church_song_list(uuid) from public, anon;
grant execute on function public.church_song_list(uuid) to authenticated;
