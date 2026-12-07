-- 0113: a service ends when its console is closed.
--
-- Most churches never press End service: in the 30 days to 2026-12-07, 31 of
-- 70 services were left open and closed later as "abandoned", up to hours
-- after the last word. The listening console now says when its tab or
-- browser is closing (api/services/closing sets closing_at). A reload says
-- the same thing, then starts listening again within seconds, so the
-- service is ended only when nothing has been heard or written since: then
-- it ends at the moment it was closed, as "closed".
--
-- The check runs every 5 minutes (it was 15), so a closed service ends soon.
--
-- Safe to run again.

alter table public.services add column if not exists closing_at timestamptz;

alter table public.services drop constraint if exists services_end_reason_check;
alter table public.services add constraint services_end_reason_check check (end_reason in ('operator', 'silence', 'abandoned', 'replaced', 'chatter', 'closed'));

create or replace function public.close_stale_services_all()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  closed integer;
  left_open integer;
begin
  with activity as (
    select s.id,
           s.closing_at,
           greatest(
             s.started_at,
             coalesce(s.listening_at, s.started_at),
             coalesce((select max(t.created_at) from transcript_segments t where t.service_id = s.id), s.started_at),
             coalesce((select max(v.shown_at) from verses_shown v where v.service_id = s.id), s.started_at)
           ) as last_at
    from services s
    where s.ended_at is null and s.closing_at is not null and s.closing_at < now() - interval '2 minutes'
  )
  -- Closed, and nothing since (a reload would have listened again by now).
  update services s
     set ended_at = a.closing_at, end_reason = 'closed'
    from activity a
   where s.id = a.id and a.last_at < a.closing_at + interval '15 seconds';
  get diagnostics closed = row_count;

  -- Left open (0086, 0109): unchanged.
  with activity as (
    select s.id,
           greatest(
             s.started_at,
             coalesce((select max(t.created_at) from transcript_segments t where t.service_id = s.id), s.started_at),
             coalesce((select max(v.shown_at) from verses_shown v where v.service_id = s.id), s.started_at)
           ) as last_at,
           s.listening_at,
           make_interval(mins => greatest(60, coalesce((c.settings->>'silence_end_minutes')::int, 20) + 30)) as quiet
    from services s
    join churches c on c.id = s.church_id
    where s.ended_at is null
  )
  update services s
     set ended_at = a.last_at, end_reason = 'abandoned'
    from activity a
   where s.id = a.id and a.last_at < now() - a.quiet
     and (a.listening_at is null or a.listening_at < now() - interval '5 minutes');
  get diagnostics left_open = row_count;
  return closed + left_open;
end;
$$;
revoke all on function public.close_stale_services_all() from public, anon, authenticated;

select cron.unschedule('close-stale-services') where exists (select 1 from cron.job where jobname = 'close-stale-services');
select cron.schedule('close-stale-services', '*/5 * * * *', 'select public.close_stale_services_all()');
