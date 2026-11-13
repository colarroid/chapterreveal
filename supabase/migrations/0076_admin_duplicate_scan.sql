-- The admin site's duplicate scan (Lyrics → Scan for duplicates) compares
-- every library song's words and sends the pairs it finds to Review, where the
-- admin keeps one copy or keeps both. The admin site may only read
-- song_reviews, so the pairs go in through this function: platform admins
-- only, and a pair already reviewed either way round (kept both, say) is left
-- alone. The newer song of each pair is the one "added" (song_id), the older
-- the one it looks like (other_song_id), as when a church adds a song.

create or replace function public.admin_flag_duplicates(p_pairs jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  pair jsonb;
  a uuid;
  b uuid;
  newer uuid;
  older uuid;
  added integer := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform admins can do this.' using errcode = '42501';
  end if;
  for pair in select * from jsonb_array_elements(coalesce(p_pairs, '[]'::jsonb)) limit 500
  loop
    a := (pair->>'a')::uuid;
    b := (pair->>'b')::uuid;
    continue when a is null or b is null or a = b;
    -- Both still in the shared library.
    continue when (select count(*) from songs where id in (a, b) and church_id is null) < 2;
    -- Already reviewed, open or decided, either way round.
    continue when exists (
      select 1 from song_reviews
      where kind = 'duplicate' and ((song_id = a and other_song_id = b) or (song_id = b and other_song_id = a))
    );
    select id into newer from songs where id in (a, b) order by created_at desc, id desc limit 1;
    older := case when newer = a then b else a end;
    insert into song_reviews (kind, song_id, other_song_id, church_id, similarity)
    values ('duplicate', newer, older, null, least(1, greatest(0, coalesce((pair->>'similarity')::real, 0))))
    on conflict do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end;
$$;

revoke all on function public.admin_flag_duplicates(jsonb) from public, anon;
grant execute on function public.admin_flag_duplicates(jsonb) to authenticated;
