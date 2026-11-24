-- 0101: no one downloads a Bible from storage themselves. Until now a
-- signed-in church member's own session could read a published licensed
-- Bible's file (and a built-in one) straight from the private "bibles"
-- bucket, as plain text, beside the encrypted copy the app gives them. Now
-- only the app's server reads the bucket (with the service key, after
-- checking the member and that the translation is published:
-- api/bible/[id]/[version]), and every copy that leaves it is encrypted with
-- the church's key. Platform admins still upload and manage the files.
--
-- Apply only once the app that reads with the service key is live: before
-- that, consoles would fail to load their Bibles.

drop policy if exists "members read published bibles" on storage.objects;
drop policy if exists "members read built-in bibles" on storage.objects;
