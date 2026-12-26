-- 0131: a service left open ends at the last thing done in it, songs and slides included.
--
-- Left open, a service was ended at its last word heard or verse shown.
-- Harvesting Faith's Christmas morning (2026-12-25) had neither: the
-- microphone caught nothing for half an hour while four songs went up, and
-- History showed a service of 0 minutes. Now lyrics and slides put up count
-- too, and one with nothing at all recorded ends when its console last
-- listened.
--
-- And one still being listened to is never ended by opening a page. The
-- consoles and History call close_stale_services(), which ended a service
-- with no words for half an hour whether or not a console was listening:
-- that same morning, opening the console again at 09:07 ended it and a
-- second service began; City of Christ Arepo's of 2026-12-13 06:08 went the
-- same way. The five-minute check already looked at listening_at (0109).
--
-- Safe to run again.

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
             s.listening_at,
             (select max(t.created_at) from transcript_segments t where t.service_id = s.id),
             (select max(v.shown_at) from verses_shown v where v.service_id = s.id),
             (select max(o.shown_at) from songs_shown o where o.service_id = s.id),
             (select max(m.shown_at) from slide_moments m where m.service_id = s.id)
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

  -- Left open (0086, 0109). (greatest() passes over nulls.)
  with activity as (
    select s.id, s.started_at, s.listening_at,
           greatest(
             s.started_at,
             (select max(t.created_at) from transcript_segments t where t.service_id = s.id),
             (select max(v.shown_at) from verses_shown v where v.service_id = s.id),
             (select max(o.shown_at) from songs_shown o where o.service_id = s.id),
             (select max(m.shown_at) from slide_moments m where m.service_id = s.id)
           ) as last_at,
           make_interval(mins => greatest(60, coalesce((c.settings->>'silence_end_minutes')::int, 20) + 30)) as quiet
    from services s
    join churches c on c.id = s.church_id
    where s.ended_at is null
  )
  update services s
     set ended_at = case when a.last_at = a.started_at then greatest(a.started_at, a.listening_at) else a.last_at end,
         end_reason = 'abandoned'
    from activity a
   where s.id = a.id and a.last_at < now() - a.quiet
     and (a.listening_at is null or a.listening_at < now() - interval '5 minutes');
  get diagnostics left_open = row_count;
  return closed + left_open;
end;
$$;
revoke all on function public.close_stale_services_all() from public, anon, authenticated;

create or replace function public.close_stale_services(p_church uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  quiet interval;
  closed integer;
begin
  if not (p_church = public.my_church_id() or public.is_platform_admin()) then
    raise exception 'Not your church' using errcode = '42501';
  end if;

  select make_interval(mins => greatest(30, coalesce((settings->>'silence_end_minutes')::int, 20) + 10))
    into quiet
    from churches where id = p_church;

  with activity as (
    select s.id, s.started_at, s.listening_at,
           greatest(
             s.started_at,
             (select max(t.created_at) from transcript_segments t where t.service_id = s.id),
             (select max(v.shown_at) from verses_shown v where v.service_id = s.id),
             (select max(o.shown_at) from songs_shown o where o.service_id = s.id),
             (select max(m.shown_at) from slide_moments m where m.service_id = s.id)
           ) as last_at
    from services s
    where s.church_id = p_church and s.ended_at is null
  )
  update services s
     set ended_at = case when a.last_at = a.started_at then greatest(a.started_at, a.listening_at) else a.last_at end,
         end_reason = 'abandoned'
    from activity a
   where s.id = a.id and a.last_at < now() - quiet
     and (a.listening_at is null or a.listening_at < now() - interval '5 minutes');

  get diagnostics closed = row_count;
  return closed;
end;
$$;
revoke all on function public.close_stale_services(uuid) from public, anon;
grant execute on function public.close_stale_services(uuid) to authenticated;

-- The ones already ended at 0 minutes though songs or slides went up in them.
update public.services s
   set ended_at = a.last_at
  from (
    select x.id, greatest(
             (select max(o.shown_at) from songs_shown o where o.service_id = x.id),
             (select max(m.shown_at) from slide_moments m where m.service_id = x.id)
           ) as last_at
      from public.services x
     where x.end_reason = 'abandoned' and x.ended_at = x.started_at
  ) a
 where s.id = a.id and a.last_at > s.started_at;
