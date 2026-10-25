-- Churches delete the songs they added (decided 2026-10-25).
--
-- A song this church added that no other church has in its library is
-- deleted from ReedArk completely: its library, All songs, detection.
-- Otherwise (another church uses it, or it came from ReedArk's library)
-- it only leaves this church's library, as Take out did.
--
-- Tags, orders, how it's sung, its sounds and pending reviews go with the
-- song (on delete cascade). History keeps its titles. Playlists hold song
-- ids in a list, so a deleted song is taken out of every playlist here,
-- for deletes from the admin site too.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create or replace function public.forget_deleted_song()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update setlists set song_ids = array_remove(song_ids, old.id) where old.id = any(song_ids);
  return old;
end;
$$;
drop trigger if exists songs_forget_deleted on public.songs;
create trigger songs_forget_deleted after delete on public.songs
  for each row execute function public.forget_deleted_song();

-- Whether this church can delete a song from ReedArk: it added it, and no
-- other church has it in its library.
create or replace function public.song_is_ours(p_song uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from songs s
    where s.id = p_song
      and exists (select 1 from church_songs where church_id = public.my_church_id() and song_id = p_song)
      and exists (select 1 from church_members m where m.church_id = public.my_church_id() and m.user_id = s.created_by)
      and not exists (select 1 from church_songs where song_id = p_song and church_id <> public.my_church_id())
  );
$$;
revoke all on function public.song_is_ours(uuid) from public, anon;
grant execute on function public.song_is_ours(uuid) to authenticated;

-- Deletes a song from this church: from ReedArk when it's the church's own
-- ('deleted'), else from its library only ('removed').
create or replace function public.delete_song(p_song uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare church uuid := public.my_church_id();
begin
  if church is null or not exists (select 1 from church_songs where church_id = church and song_id = p_song) then
    raise exception 'That song isn''t in your library.' using errcode = '42501';
  end if;
  if public.song_is_ours(p_song) then
    delete from songs where id = p_song;
    return 'deleted';
  end if;
  delete from song_reviews where kind = 'edit' and song_id = p_song and church_id = church and resolved_at is null;
  delete from church_songs where church_id = church and song_id = p_song;
  return 'removed';
end;
$$;
revoke all on function public.delete_song(uuid) from public, anon;
grant execute on function public.delete_song(uuid) to authenticated;
