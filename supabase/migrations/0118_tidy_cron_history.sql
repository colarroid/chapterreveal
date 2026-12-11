-- 0118: the scheduler's run history is kept a week, and the songs backup of
-- 2026-10-23 goes.
--
-- pg_cron keeps a row for every run of every job (cron.job_run_details):
-- 4,664 rows by 2026-12-11, about 400 more a day, never cleared. A week is
-- enough to see a job failing. The backup was made before the songs fix of
-- 2026-10-23 and isn't read by anything (removed with the owner's OK).
--
-- Run after 0117. Safe to run again.

select cron.unschedule('forget-cron-history') where exists (select 1 from cron.job where jobname = 'forget-cron-history');
select cron.schedule('forget-cron-history', '29 4 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

drop table if exists public.songs_backup_2026_10_23;
