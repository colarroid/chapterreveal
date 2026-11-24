-- 0103: the whole of a Bible or of the song library is never to be had from
-- the database, by anyone signed in, admins and operators included. They
-- reach the console only through the app's server, encrypted with the
-- church's key, sealed to that console (lib/library/server):
--   - the church's key no longer comes from a function anyone signed in can
--     call (bible_key): the server reads it, and seals it to the console;
--   - the song lyrics (songs.slides, body, words; church_songs.slides) can't
--     be selected: titles, authors, CCLI numbers and first lines still can
--     (search, the song list, reports). Writing songs goes through the
--     functions that already did it (add_song, save_song, reset_song...).
--
-- Apply only once the app that reads through the server is live: before
-- that, consoles would fail to load their Bibles and songs.

revoke execute on function public.bible_key() from public, anon, authenticated;

revoke select on public.songs from anon, authenticated;
grant select (id, church_id, title, author, copyright, ccli_number, first_line, source, fingerprint, created_by, created_at, updated_at, library, based_on) on public.songs to authenticated;

revoke select on public.church_songs from anon, authenticated;
grant select (church_id, song_id, title, author, added_by, added_at, updated_at) on public.church_songs to authenticated;
