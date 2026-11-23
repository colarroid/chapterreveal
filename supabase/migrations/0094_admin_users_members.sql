-- 0094: the admin site's people list shows congregation members' church.
--
-- admin_users() only looked at church_members (the media team), so people
-- who joined a church as members (church_followers, migration 0066) showed
-- "No church yet". Now the media team's church comes first; otherwise the
-- church they joined most recently as a member, with the role "member".

create or replace function public.admin_users()
returns table (
  user_id uuid,
  email text,
  first_name text,
  last_name text,
  phone text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed boolean,
  church_id uuid,
  church_name text,
  role text,
  is_platform_admin boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.assert_platform_admin();
  return query
    select u.id, u.email::text, coalesce(p.first_name, ''), coalesce(p.last_name, ''), p.phone,
           u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
           c.id, c.name, coalesce(m.role, case when f.church_id is not null then 'member' end), pa.user_id is not null
    from auth.users u
    left join profiles p on p.id = u.id
    left join church_members m on m.user_id = u.id
    left join lateral (
      select cf.church_id from church_followers cf where cf.user_id = u.id order by cf.created_at desc limit 1
    ) f on m.user_id is null
    left join churches c on c.id = coalesce(m.church_id, f.church_id)
    left join platform_admins pa on pa.user_id = u.id
    order by u.created_at desc;
end;
$$;

revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
