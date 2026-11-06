-- 0070: Song Lab is scrapped for now (2026-11-06): its tables, functions and
-- storage rules go. Undoes 0051, 0052 to 0060.
--
-- Stays: the song library, including songs added through the Lab's review, and
-- what live detection learned (song_sounds, song_performances).
--
-- The two buckets, worship-recordings and song-lab, can't be removed from SQL:
-- delete them in the Supabase dashboard (Storage).
--
-- This permanently deletes the Lab's results, reviews and learned corrections.
-- Paste into the Supabase SQL editor and run once. Safe to run again.

drop policy if exists "members add worship recordings" on storage.objects;
drop policy if exists "admins play song lab audio" on storage.objects;

drop table if exists public.worship_chunks;
drop table if exists public.song_lab_segments;
drop table if exists public.song_lab_services;
drop table if exists public.song_lab_corrections;

drop function if exists public.song_lab_feed(uuid, uuid, uuid, jsonb, integer[]);
drop function if exists public.song_lab_join(uuid);
drop function if exists public.song_lab_split(uuid, integer);
drop function if exists public.song_lab_similar(text, text);
drop function if exists public.song_lab_overview();
drop function if exists public.records_worship(uuid);
