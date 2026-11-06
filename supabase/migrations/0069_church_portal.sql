-- The church's admin platform (2026-11-06): sermon review, members and the QR
-- code move to church.reedark.com, for church admins only. Each sermon gets a
-- service name the church can change. Members give their gender, so a church
-- can send a message to everyone, or to men or women only. Messages are read
-- in the member's app.

-- Only admins review and publish now, so the operators an admin named lose it.
create or replace function public.can_approve_sermons(p_church uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from church_members
    where church_id = p_church and user_id = auth.uid() and role = 'admin'
  )
$$;

create or replace function public.sermon_reminders_due()
returns table (id uuid, title text, church_name text, emails text[])
language sql stable security definer set search_path = public as $$
  select s.id, s.title, c.name, array_agg(u.email::text)
  from sermon_summaries s
  join churches c on c.id = s.church_id
  join church_members m on m.church_id = s.church_id and m.role = 'admin'
  join auth.users u on u.id = m.user_id
  where s.status = 'draft' and s.reminded_at is null
    and s.created_at < now() - interval '2 days'
    and u.email is not null
  group by s.id, s.title, c.name
$$;

-- The service's name: "Sunday Service" until the church says otherwise.
alter table public.sermon_summaries
  add column if not exists service_name text not null default 'Sunday Service';

-- A member's gender, and when they last opened their messages.
alter table public.church_followers
  add column if not exists gender text check (gender in ('male', 'female')),
  add column if not exists messages_seen_at timestamptz not null default now();

-- Joining takes the gender given on the form. A member who confirmed in another
-- browser comes back without the form, so it's also read from their sign-up.
drop function if exists public.join_church(text);
create function public.join_church(p_slug text, p_gender text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_church uuid;
  v_gender text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select c.id into v_church from churches c where c.member_slug = lower(trim(p_slug));
  if v_church is null then
    raise exception 'That church link is not recognised' using errcode = 'P0002';
  end if;
  select coalesce(p_gender, u.raw_user_meta_data->>'gender') into v_gender from auth.users u where u.id = auth.uid();
  if v_gender is not null and v_gender not in ('male', 'female') then v_gender := null; end if;
  insert into church_followers (church_id, user_id, gender) values (v_church, auth.uid(), v_gender)
    on conflict (church_id, user_id) do update set gender = coalesce(excluded.gender, church_followers.gender);
  return v_church;
end $$;
revoke all on function public.join_church(text, text) from public, anon;
grant execute on function public.join_church(text, text) to authenticated;

-- A member gives or changes their gender, for every church they joined.
create or replace function public.set_my_gender(p_gender text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_gender not in ('male', 'female') then
    raise exception 'Choose male or female' using errcode = '22023';
  end if;
  update church_followers set gender = p_gender where user_id = auth.uid();
end $$;
revoke all on function public.set_my_gender(text) from public, anon;
grant execute on function public.set_my_gender(text) to authenticated;

-- Both now return the service's name, which changes their shape.
drop function if exists public.member_sermons();
create function public.member_sermons()
returns table (id uuid, church_id uuid, church_name text, title text, preacher text, overview text, preached_at timestamptz, service_name text)
language sql stable security definer set search_path = public as $$
  select s.id, s.church_id, c.name, s.title, s.preacher, s.overview, sv.started_at, s.service_name
  from sermon_summaries s
  join church_followers f on f.church_id = s.church_id and f.user_id = auth.uid()
  join churches c on c.id = s.church_id
  join services sv on sv.id = s.service_id
  where s.status = 'published'
  order by sv.started_at desc
$$;
revoke all on function public.member_sermons() from public, anon;
grant execute on function public.member_sermons() to authenticated;

drop function if exists public.member_sermon(uuid);
create function public.member_sermon(p_id uuid)
returns table (id uuid, church_name text, title text, preacher text, overview text, key_points jsonb, reflection_questions jsonb, scriptures jsonb, preached_at timestamptz, service_name text)
language sql stable security definer set search_path = public as $$
  select s.id, c.name, s.title, s.preacher, s.overview, s.key_points, s.reflection_questions, s.scriptures, sv.started_at, s.service_name
  from sermon_summaries s
  join church_followers f on f.church_id = s.church_id and f.user_id = auth.uid()
  join churches c on c.id = s.church_id
  join services sv on sv.id = s.service_id
  where s.id = p_id and s.status = 'published'
$$;
revoke all on function public.member_sermon(uuid) from public, anon;
grant execute on function public.member_sermon(uuid) to authenticated;

-- The church's members, for its admins only.
create or replace function public.church_congregation()
returns table (user_id uuid, first_name text, last_name text, email text, gender text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_church_admin(public.my_church_id()) then
    raise exception 'Only a church admin can see this' using errcode = '42501';
  end if;
  return query
    select f.user_id, coalesce(p.first_name, ''), coalesce(p.last_name, ''), u.email::text, f.gender, f.created_at
    from church_followers f
    join auth.users u on u.id = f.user_id
    left join profiles p on p.id = f.user_id
    where f.church_id = public.my_church_id()
    order by f.created_at desc;
end $$;
revoke all on function public.church_congregation() from public, anon;
grant execute on function public.church_congregation() to authenticated;

-- Messages from a church to its members.
create table public.church_messages (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  audience text not null check (audience in ('all', 'male', 'female')),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 4000),
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index church_messages_church on public.church_messages(church_id, created_at desc);

alter table public.church_messages enable row level security;

create policy "admins read their church's messages" on public.church_messages
  for select using (public.is_church_admin(church_id));
create policy "admins send messages" on public.church_messages
  for insert with check (public.is_church_admin(church_id) and church_id = public.my_church_id() and sent_by = auth.uid());
create policy "admins delete messages" on public.church_messages
  for delete using (public.is_church_admin(church_id));

grant select, insert, delete on public.church_messages to authenticated;
grant select, insert, update, delete on public.church_messages to service_role;

-- A member's messages: to everyone, or to their gender. Only those sent since
-- they joined, and through this function only.
create or replace function public.member_messages()
returns table (id uuid, church_name text, title text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, c.name, m.title, m.body, m.created_at
  from church_messages m
  join church_followers f on f.church_id = m.church_id and f.user_id = auth.uid()
  join churches c on c.id = m.church_id
  where (m.audience = 'all' or m.audience = f.gender) and m.created_at >= f.created_at
  order by m.created_at desc
  limit 100
$$;
revoke all on function public.member_messages() from public, anon;
grant execute on function public.member_messages() to authenticated;

-- What the foot of a member's pages needs: how many messages are new, and
-- whether they still have to give their gender.
create or replace function public.member_status()
returns table (unread bigint, needs_gender boolean)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from church_messages m
      join church_followers f on f.church_id = m.church_id and f.user_id = auth.uid()
      where (m.audience = 'all' or m.audience = f.gender) and m.created_at > f.messages_seen_at),
    exists (select 1 from church_followers f where f.user_id = auth.uid() and f.gender is null)
$$;
revoke all on function public.member_status() from public, anon;
grant execute on function public.member_status() to authenticated;

create or replace function public.mark_messages_seen()
returns void language sql security definer set search_path = public as $$
  update church_followers set messages_seen_at = now() where user_id = auth.uid()
$$;
revoke all on function public.mark_messages_seen() from public, anon;
grant execute on function public.mark_messages_seen() to authenticated;
