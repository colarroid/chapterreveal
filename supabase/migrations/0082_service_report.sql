-- 0082: a daily report of the last day's services, emailed to ReedArk's
-- owner (api/cron/service-report): verses that flashed up wrong, Auto's
-- picks the operator replaced, references heard while Live or Auto was off,
-- untitled sermon points, services left listening. So we hear about what
-- went wrong before a church tells us.
--
-- The database calls it every morning (pg_cron and pg_net), like the sign-in
-- check (0080). ops_state keeps which services were reported.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

select cron.unschedule('service-report') where exists (select 1 from cron.job where jobname = 'service-report');
select cron.schedule('service-report', '17 5 * * *', $$select net.http_get('https://reedark.com/api/cron/service-report', timeout_milliseconds := 60000)$$);
