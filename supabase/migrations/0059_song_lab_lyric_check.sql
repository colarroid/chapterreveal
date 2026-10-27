-- 0059: how well Song Lab heard each reviewed passage, measured against its song's lyrics (2026-10-27).
--
-- When a passage's song has been confirmed, picked or added in review, Song
-- Lab (RASL) lines what it heard up with the lyrics, line by line (the same
-- way it learns corrections), and counts the words it got wrong in the
-- stretches that line up. Ad-libs and variants that don't line up with any
-- lyric line aren't counted. The review dashboard's Accuracy page adds these
-- up: the transcription accuracy auto-push waits on (docs/spec.md).
--
--   {"lyric_words": words of the lyric lines lined up,
--    "wrong": word edits between what was heard and those lines,
--    "lined_up": words heard that lined up, "heard": all words heard}
--
-- Run after 0058. Safe to re-run.

alter table public.song_lab_segments add column if not exists lyric_check jsonb;
