-- Services left open (the laptop shut or the tab closed without End) are
-- closed by the database itself, at their last activity, every 15 minutes.
-- Before, they were closed only when someone at that church next opened a
-- console (close_stale_services), so History and the service reports showed
-- them "live" for hours or days. Nothing was being spent meanwhile: audio is
-- only sent while a console listens.
--
-- Quiet for at least an hour (and the church's silence setting plus 30
-- minutes) before it's closed: longer than the console's own silence end,
-- so a console still open but offline for a while, its lines waiting to be
-- sent, isn't closed under it.

create or replace function public.close_stale_services_all()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  closed integer;
begin
  with activity as (
    select s.id,
           greatest(
             s.started_at,
             coalesce((select max(t.created_at) from transcript_segments t where t.service_id = s.id), s.started_at),
             coalesce((select max(v.shown_at) from verses_shown v where v.service_id = s.id), s.started_at)
           ) as last_at,
           make_interval(mins => greatest(60, coalesce((c.settings->>'silence_end_minutes')::int, 20) + 30)) as quiet
    from services s
    join churches c on c.id = s.church_id
    where s.ended_at is null
  )
  update services s
     set ended_at = a.last_at, end_reason = 'abandoned'
    from activity a
   where s.id = a.id and a.last_at < now() - a.quiet;
  get diagnostics closed = row_count;
  return closed;
end;
$$;
revoke all on function public.close_stale_services_all() from public, anon, authenticated;

select cron.unschedule('close-stale-services') where exists (select 1 from cron.job where jobname = 'close-stale-services');
select cron.schedule('close-stale-services', '*/15 * * * *', 'select public.close_stale_services_all()');
