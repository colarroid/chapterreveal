-- Join requests nobody answers (lib/ops/join-reminders.ts): when the
-- church's admins were reminded (after two days), and when ReedArk was told
-- (after a week, or at once with no admin to ask). Asking again starts both
-- over. Sent with the daily emails (api/cron/sermon-reminders).
alter table public.join_requests add column if not exists reminded_at timestamptz;
alter table public.join_requests add column if not exists escalated_at timestamptz;

create or replace function public.request_to_join(p_church uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from church_members where user_id = auth.uid()) then
    raise exception 'This account already belongs to a church';
  end if;
  if not exists (select 1 from churches where id = p_church) then
    raise exception 'That church is no longer on ReedArk';
  end if;
  insert into join_requests (church_id, user_id) values (p_church, auth.uid())
  on conflict (user_id) do update set church_id = excluded.church_id, created_at = now(), reminded_at = null, escalated_at = null
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.request_to_join(uuid) from public, anon;
grant execute on function public.request_to_join(uuid) to authenticated;
