-- 0078: one service, whichever computer is listening.
--
-- A second computer pressing Start while a service is running used to end
-- that service and start a new one: Habitat's two laptops did that to each
-- other five times on 2026-11-15, and History showed five services. Now the
-- second computer takes over listening for the same service: it writes its
-- own id here, and the first one, seeing another id, stops listening.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

alter table public.services add column if not exists listening_on text;
