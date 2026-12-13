-- Why a service ended, when there's more to say than end_reason: the AI's
-- reason for "no service going on", or "only talk heard for 30 minutes"
-- (end_reason 'chatter'). Read back into History's "restarted" gap, so the
-- service check can see why listening stopped (City of Christ Arepo,
-- 2026-12-13, couldn't be told).
alter table public.services add column if not exists end_note text check (char_length(end_note) <= 200);
