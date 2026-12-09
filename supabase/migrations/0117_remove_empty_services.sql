-- 0117: services that weren't services are taken out of churches' history.
--
-- A console left listening to an empty room, a mic check, a laptop that
-- started a service offline and slept (RCCG LP70, 2026-12-07: "13 hours",
-- not a word): ended, nothing said and nothing shown. An hour after it ends
-- (so a computer that was offline has sent what it heard), a service with
-- fewer than 100 words and nothing on the screens (no verse, song, slide or
-- sermon point, no summary) is deleted, with everything kept under it.
--
-- A worship night or a service with no sermon is kept: it said and showed
-- things. One line about each removed service stays in removed_services, for
-- the team only, so the service check can still see an empty service that was
-- really a microphone not reaching ReedArk.
--
-- Run after 0116. Safe to run again.

create table if not exists public.removed_services (
  id uuid primary key,
  church_id uuid not null references public.churches(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  end_reason text,
  audio_seconds integer,
  words integer not null,
  gaps jsonb,
  console jsonb,
  removed_at timestamptz not null default now()
);
alter table public.removed_services enable row level security;
-- No policies: only the team reads it (service role).

create or replace function public.remove_empty_services()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  with empty as (
    select s.*,
           (select coalesce(sum(array_length(regexp_split_to_array(trim(t.text), '\s+'), 1)), 0)
              from transcript_segments t where t.service_id = s.id) as words
    from services s
    where s.ended_at is not null
      and s.ended_at < now() - interval '1 hour'
      and s.ended_at > now() - interval '3 days'
      and not exists (select 1 from verses_shown v where v.service_id = s.id)
      and not exists (select 1 from songs_shown x where x.service_id = s.id)
      and not exists (select 1 from slide_moments m where m.service_id = s.id)
      and not exists (select 1 from sermon_point_events p where p.service_id = s.id and p.kind = 'shown')
      and not exists (select 1 from sermon_summaries m where m.service_id = s.id or s.id = any(m.part_ids))
  ),
  noted as (
    insert into removed_services (id, church_id, started_at, ended_at, end_reason, audio_seconds, words, gaps, console)
    select e.id, e.church_id, e.started_at, e.ended_at, e.end_reason, e.audio_seconds, e.words,
           (select jsonb_agg(jsonb_build_object('reason', g.reason, 'secs', round(extract(epoch from (g.ended_at - g.started_at))), 'detail', g.detail))
              from listening_gaps g where g.service_id = e.id),
           e.console
    from empty e
    where e.words < 100
    on conflict (id) do nothing
    returning id
  )
  delete from services s using noted n where s.id = n.id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.remove_empty_services() from public, anon, authenticated;

select cron.unschedule('remove-empty-services') where exists (select 1 from cron.job where jobname = 'remove-empty-services');
select cron.schedule('remove-empty-services', '*/15 * * * *', 'select public.remove_empty_services()');
