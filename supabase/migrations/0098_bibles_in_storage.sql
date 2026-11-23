-- 0098: the Bibles are no longer in the app's deployment (every deploy
-- carried its own 49 MB copy), and every Bible reaches churches encrypted.
--
-- The built-in, public-domain ones are in the private "bibles" bucket under
-- built-in/<id>.json, next to the licensed ones. A signed-in church member
-- gets them only through /api/bible/<id>/builtin, encrypted with the
-- church's key (as licensed ones), and the browser keeps that encrypted copy
-- for offline use. The files are uploaded from data/bibles in the repo
-- (npm run bible:all builds them there).
--
-- The word study (Hebrew and Greek words, not Bible text) is in the public
-- "bibles-public" bucket, served by the app at /bibles/words-<n>.json.
--
-- Applied on 2026-11-23. Safe to run again.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bibles-public', 'bibles-public', true, 10485760, array['application/json'])
on conflict (id) do nothing;

drop policy if exists "members read built-in bibles" on storage.objects;
create policy "members read built-in bibles" on storage.objects for select to authenticated
  using (bucket_id = 'bibles' and name like 'built-in/%' and public.my_church_id() is not null);
