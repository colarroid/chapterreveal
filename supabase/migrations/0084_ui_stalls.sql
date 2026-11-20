-- How smoothly the media desk's console ran during a service: freezes of the
-- page (a long task, the browser busy and not answering clicks or drawing),
-- counted by the console that listened and saved with the service, for the
-- service report (lib/ops/service-report.ts). Counts only, nothing heard.
-- { "over100": n, "over250": n, "over1000": n, "worst_ms": n, "busy_ms": n, "minutes": n }
alter table public.services add column if not exists ui_stalls jsonb;
