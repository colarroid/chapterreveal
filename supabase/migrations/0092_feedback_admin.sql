-- The admin site's Feedback page: every "Help ReedArk improve" response,
-- with its church and person, newest first; each marked read (when, by
-- which admin) or not. Platform admins only (assert_platform_admin).
--
-- Run after 0091. Safe to run again.

alter table public.feedback add column if not exists read_at timestamptz;
alter table public.feedback add column if not exists read_by uuid references auth.users(id) on delete set null;

create or replace function public.admin_feedback()
returns table(id uuid, round text, created_at timestamptz, score smallint, answers jsonb, read_at timestamptz,
              church_id uuid, church_name text, user_id uuid, email text, first_name text, last_name text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
    select f.id, f.round, f.created_at, f.score, f.answers, f.read_at,
           c.id, c.name, u.id, u.email::text, coalesce(p.first_name, ''), coalesce(p.last_name, ''), m.role
    from feedback f
    left join churches c on c.id = f.church_id
    left join auth.users u on u.id = f.user_id
    left join profiles p on p.id = f.user_id
    left join church_members m on m.user_id = f.user_id and m.church_id = f.church_id
    order by f.created_at desc;
end;
$$;

create or replace function public.admin_mark_feedback(p_id uuid, p_read boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  update feedback
     set read_at = case when p_read then coalesce(read_at, now()) else null end,
         read_by = case when p_read then coalesce(read_by, auth.uid()) else null end
   where id = p_id;
end;
$$;

revoke all on function public.admin_feedback() from public, anon;
revoke all on function public.admin_mark_feedback(uuid, boolean) from public, anon;
grant execute on function public.admin_feedback() to authenticated;
grant execute on function public.admin_mark_feedback(uuid, boolean) to authenticated;
