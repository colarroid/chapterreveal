-- "Use this slide for…" in a slide's menu (Slides): the part of the service
-- it's shown at, offered to the operator when that part is heard starting.
-- Empty: found by its name, or its presentation's (src/lib/slides/parts.ts).
-- 'none': never offered.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

alter table public.slides add column if not exists moment text
  check (moment in ('welcome', 'first_timers', 'offering', 'announcements', 'birthdays', 'prayer', 'closing', 'none'));
