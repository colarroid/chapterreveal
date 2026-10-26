-- Plans by service time (2026-10-26). Free has every feature, with 8 hours
-- of service time in all (the audio listened to, services.audio_seconds);
-- Pro (still 'paid' in church_plans) is unlimited. So Free's storage limits
-- go, and nothing expires any more. Keep in step with src/lib/plans.ts.

-- Every church gets what Paid had: no limits, up to 6 pictures on a slide.
create or replace function public.plan_limit(p_church uuid, p_kind text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case p_kind when 'slide_images' then 6 end;
$$;
grant execute on function public.plan_limit(uuid, text) to authenticated;

-- Picture and video slides no longer expire after 7 days on Free.
update public.slides set expires_at = null where expires_at is not null;
create or replace function public.slide_plan_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update slides set expires_at = null where church_id = new.church_id and expires_at is not null;
  return new;
end;
$$;

/**
 * The signed-in member's church: its plan, its service time limit in seconds
 * (null on Pro), the seconds used in all, and the seconds used before the
 * service that's open now (all of them when none is). A service that started
 * within the limit runs to its end; only a new one is stopped.
 */
create or replace function public.service_time()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with church as (select public.my_church_id() as id),
  open as (
    select s.id from services s, church
    where s.church_id = church.id and s.ended_at is null
    order by s.started_at desc limit 1
  )
  select jsonb_build_object(
    'plan', public.church_plan(church.id),
    'limit', case when public.church_plan(church.id) = 'paid' then null else 8 * 3600 end,
    'used', (select coalesce(sum(audio_seconds), 0) from services s where s.church_id = church.id),
    'used_before_open', (select coalesce(sum(audio_seconds), 0) from services s where s.church_id = church.id and s.id not in (select id from open))
  )
  from church
  where church.id is not null;
$$;
revoke all on function public.service_time() from public, anon;
grant execute on function public.service_time() to authenticated;
