-- 0053: Song Lab's online suggestion for a passage it couldn't name (2026-10-27).
--
-- For a passage that matches no library song, Song Lab (RASL) has Claude
-- search the web for the lines heard and saves which song it found:
--   {"found": true, "title": ..., "artist": ..., "confidence": "high" | "medium" | "low",
--    "sources": [urls], "reason": ..., "searched_at": ...}
-- Only the song's identity, never lyrics. The review dashboard shows it
-- next to the passage; an admin decides.
--
-- Run after 0052. Safe to re-run.

alter table public.song_lab_segments add column if not exists online jsonb;
