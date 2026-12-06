-- A service the console stopped because it heard only talk for half an
-- hour (lib/live/chatter.ts): the service over and the console left on, or
-- the media team chatting by the microphone (RCCG LP70, 2026-12-06: four
-- hours of it). Told apart from silence in History and the service report.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

alter table public.services drop constraint if exists services_end_reason_check;
alter table public.services add constraint services_end_reason_check check (end_reason in ('operator', 'silence', 'abandoned', 'replaced', 'chatter'));
