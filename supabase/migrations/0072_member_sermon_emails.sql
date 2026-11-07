-- Members get an email when their church approves a new sermon (2026-11-07).
-- One email a sermon, however many times it's unpublished and approved again.
-- Members can turn these off in Settings, or from the link in any of them.

alter table public.sermon_summaries add column if not exists members_emailed_at timestamptz;

-- What's already published has been there for members to read: no email for it.
update public.sermon_summaries set members_emailed_at = now() where status = 'published' and members_emailed_at is null;

alter table public.church_followers add column if not exists email_updates boolean not null default true;

create or replace function public.set_my_email_updates(p_on boolean)
returns void language sql security definer set search_path = public as $$
  update church_followers set email_updates = p_on where user_id = auth.uid();
$$;
revoke all on function public.set_my_email_updates(boolean) from public, anon;
grant execute on function public.set_my_email_updates(boolean) to authenticated;

-- Who to email, for the server alone: it holds members' addresses.
create or replace function public.sermon_email_recipients(p_church uuid)
returns table (user_id uuid, email text, first_name text)
language sql stable security definer set search_path = public as $$
  select f.user_id, u.email::text, coalesce(p.first_name, '')
  from church_followers f
  join auth.users u on u.id = f.user_id
  left join profiles p on p.id = f.user_id
  where f.church_id = p_church
    and f.email_updates
    and u.email is not null
    and u.email_confirmed_at is not null;
$$;
revoke all on function public.sermon_email_recipients(uuid) from public, anon, authenticated;
grant execute on function public.sermon_email_recipients(uuid) to service_role;
