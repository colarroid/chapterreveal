-- 0115: what each service's console ran on.
--
-- The window and screen size, touch or mouse, the kind of device and the
-- browser (lib/live/console-info.ts), written when a console takes a
-- service and refreshed with its 30-second "still listening" update, with
-- the narrowest the window got. Nothing about the person. For the service
-- check: how many churches run ReedArk in split screen, or on an iPad.
--
-- Safe to run again.

alter table public.services add column if not exists console jsonb;
