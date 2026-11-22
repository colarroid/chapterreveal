-- Why the console wasn't hearing, kept with the gap: the computer offline,
-- the transcription session refused (and what it said), or the socket never
-- opening or closing. At Habitat (2026-11-22) the connection dropped three
-- times for ten minutes and nothing said whether it was the church's
-- internet or ReedArk. Shown in the service report.
alter table public.listening_gaps add column if not exists detail text;
