-- 0057: tell the correction memory's two kinds of fix apart (2026-10-27).
--
-- Song Lab now also learns from the lyrics of the song a reviewer confirmed
-- or chose, not only from words corrected by hand. Lessons from lyrics are
-- less certain (congregations sing variants: "Fire, it's erupting" where
-- the lyrics say "Power"), so they're only made inside a song whose lyrics
-- have the corrected words. Fixes made by hand at least twice are made
-- everywhere. by_hand counts the hand-made ones; times counts all.
--
-- Run after 0056. Safe to re-run.

alter table public.song_lab_corrections add column if not exists by_hand integer not null default 0;
