-- One service at a time per church (decided 2026-10-25). Starting a service
-- while another computer's is still running ends that one, with the reason
-- 'replaced'; the other computer sees it and stops listening. (Two
-- computers started a minute apart split a Sunday into two services.)
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

alter table public.services drop constraint if exists services_end_reason_check;
alter table public.services add constraint services_end_reason_check check (end_reason in ('operator', 'silence', 'abandoned', 'replaced'));
