-- The sermon as the console understood it while it was preached
-- (lib/live/sermon-context.ts): its points with their sub-points, the
-- scriptures that went with each and why, recaps, stories and the close. For
-- the summary, the service's History page and the Companion. Kept small.
alter table public.services add column if not exists outline jsonb;
alter table public.services drop constraint if exists services_outline_size;
alter table public.services add constraint services_outline_size check (outline is null or octet_length(outline::text) <= 100000);
