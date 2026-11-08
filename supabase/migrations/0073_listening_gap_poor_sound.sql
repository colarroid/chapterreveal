-- The console records each stretch it told the operator the sound was low or
-- hard to hear (2026-11-08), next to dropped connections and restarts, so
-- History and service reviews show when it happened.

alter table public.listening_gaps drop constraint if exists listening_gaps_reason_check;
alter table public.listening_gaps
  add constraint listening_gaps_reason_check check (reason in ('connection', 'restarted', 'poor_sound'));
