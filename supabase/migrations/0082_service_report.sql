-- 0082: a report of the services since the last one, emailed to ReedArk's
-- owner twice a week, Thursday 9 pm and Sunday 5 pm Nigeria time (20:00 and
-- 16:00 UTC) (api/cron/service-report): verses that flashed up wrong, Auto's
-- picks the operator replaced, references heard while Live or Auto was off,
-- untitled sermon points, services left listening. So we hear about what
-- went wrong before a church tells us.
--
-- The database calls it (pg_cron and pg_net), like the sign-in check (0080). ops_state keeps which services were reported.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

select cron.unschedule('service-report') where exists (select 1 from cron.job where jobname = 'service-report');
select cron.unschedule('service-report-thursday') where exists (select 1 from cron.job where jobname = 'service-report-thursday');
select cron.unschedule('service-report-sunday') where exists (select 1 from cron.job where jobname = 'service-report-sunday');
select cron.schedule('service-report-thursday', '0 20 * * 4', $$select net.http_get('https://reedark.com/api/cron/service-report', timeout_milliseconds := 60000)$$);
select cron.schedule('service-report-sunday', '0 16 * * 0', $$select net.http_get('https://reedark.com/api/cron/service-report', timeout_milliseconds := 60000)$$);
