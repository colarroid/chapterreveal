-- 0114: sermon summaries for every sermon, called by the database hourly.
--
-- The catch-up that drafts a summary for services whose console didn't ask
-- (closed, left open, or the request lost) was a Vercel daily cron, and it
-- never ran: 38 of 51 sermons in the 30 days to 2026-12-07 had no summary.
-- Like the sign-in check (0080) and the service report (0082), the database
-- calls it now (pg_cron and pg_net), every hour. The route itself runs at
-- most once in 50 minutes and sends its daily emails only on the 08:00 UTC
-- run (api/cron/sermon-reminders).
--
-- Safe to run again.

create extension if not exists pg_net with schema extensions;

select cron.unschedule('sermon-catch-up') where exists (select 1 from cron.job where jobname = 'sermon-catch-up');
select cron.schedule('sermon-catch-up', '23 * * * *', $$select net.http_get('https://reedark.com/api/cron/sermon-reminders', timeout_milliseconds := 290000)$$);
