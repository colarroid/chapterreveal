-- Why a service got no sermon summary (2026-11-06), once it's settled: too little
-- said, or the AI found no sermon in it. So the daily job doesn't send it to the
-- AI again, or spend its places on it. Left empty when the reason can change: a
-- church still under its first hours, or a failed request.

alter table public.services add column if not exists summary_skip text;
