-- 0109: when the computer listening last said it still is.
--
-- Start on a second computer asks before taking over a service another one
-- is listening to. It judged that by the last line heard (within 30
-- minutes), so a computer listening with its connection down, or to a quiet
-- room, looked idle: at Harvesting Faith (2026-12-06) a second laptop started
-- its own service while the first was still listening, and both listened all
-- afternoon. The listening console now writes the time here every 30 seconds.
--
-- Safe to run again.

alter table public.services add column if not exists listening_at timestamptz;

-- And a service whose console still says it's listening isn't closed as
-- left open (0086), however quiet the room.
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
  get diagnostics closed = row_count;
  return closed;
end;
$$;
revoke all on function public.close_stale_services_all() from public, anon, authenticated;
