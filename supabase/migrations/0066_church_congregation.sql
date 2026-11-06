-- Church members (2026-11-06): the congregation, separate from the media team
-- in church_members. Each church has one sign-up link, reedark.com/c/<member_slug>,
-- also its QR code. Signing up through it connects someone to that church, and
-- they read its approved sermons once signed in. Nothing else of the church's
-- is open to them, and the transcript never is.
--
-- The link has its own name, separate from the output address, because it's
-- printed on flyers and the output address controls the projector.

alter table public.churches add column if not exists member_slug text unique;

create or replace function public.member_slug_from(p_name text)
returns text language plpgsql stable set search_path = public as $$
declare
  base text := trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g'));
  candidate text;
  n int := 1;
begin
  if length(base) < 3 then base := 'church'; end if;
  base := left(base, 50);
  candidate := base;
  while exists (select 1 from churches where member_slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end $$;

create or replace function public.churches_member_slug()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.member_slug is null then new.member_slug := public.member_slug_from(new.name); end if;
  return new;
end $$;

drop trigger if exists churches_member_slug on public.churches;
create trigger churches_member_slug before insert on public.churches
  for each row execute function public.churches_member_slug();

do $$
declare c record;
begin
  for c in select id, name from public.churches where member_slug is null order by created_at loop
    update public.churches set member_slug = public.member_slug_from(c.name) where id = c.id;
  end loop;
end $$;

alter table public.churches alter column member_slug set not null;

create table public.church_followers (
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- When they agreed to the wording shown at sign-up.
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (church_id, user_id)
);
create index church_followers_user on public.church_followers(user_id);

alter table public.church_followers enable row level security;

create policy "people see their own memberships" on public.church_followers
  for select using (user_id = auth.uid());
create policy "the media team sees its church's members" on public.church_followers
  for select using (church_id = public.my_church_id());
create policy "people leave a church" on public.church_followers
  for delete using (user_id = auth.uid());

grant select, delete on public.church_followers to authenticated;
grant select, insert, update, delete on public.church_followers to service_role;

-- The sign-up page, for anyone: only the church's name.
create or replace function public.church_by_slug(p_slug text)
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name from churches c where c.member_slug = lower(trim(p_slug))
$$;
revoke all on function public.church_by_slug(text) from public;
grant execute on function public.church_by_slug(text) to anon, authenticated;

create or replace function public.join_church(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_church uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select c.id into v_church from churches c where c.member_slug = lower(trim(p_slug));
  if v_church is null then
    raise exception 'That church link is not recognised' using errcode = 'P0002';
  end if;
  insert into church_followers (church_id, user_id) values (v_church, auth.uid())
    on conflict (church_id, user_id) do nothing;
  return v_church;
end $$;
revoke all on function public.join_church(text) from public, anon;
grant execute on function public.join_church(text) to authenticated;

-- An admin renames the link. Printed QR codes keep the old name, so the page warns first.
create or replace function public.set_member_slug(p_slug text)
returns text language plpgsql security definer set search_path = public as $$
declare v text := lower(trim(p_slug));
begin
  if not public.is_church_admin(public.my_church_id()) then
    raise exception 'Only a church admin can change this' using errcode = '42501';
  end if;
  if v !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$' then
    raise exception 'Use 3 to 60 letters, numbers and dashes' using errcode = '22023';
  end if;
  if exists (select 1 from churches where member_slug = v and id <> public.my_church_id()) then
    raise exception 'Another church has that name' using errcode = '23505';
  end if;
  update churches set member_slug = v where id = public.my_church_id();
  return v;
end $$;
revoke all on function public.set_member_slug(text) from public, anon;
grant execute on function public.set_member_slug(text) to authenticated;

create or replace function public.member_churches()
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name from church_followers f join churches c on c.id = f.church_id
  where f.user_id = auth.uid() order by f.created_at
$$;
revoke all on function public.member_churches() from public, anon;
grant execute on function public.member_churches() to authenticated;

-- Approved sermons of the churches this person joined. Through these functions
-- only, so a member can read nothing else in the summary's row or the service.
create or replace function public.member_sermons()
returns table (id uuid, church_id uuid, church_name text, title text, preacher text, overview text, preached_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.church_id, c.name, s.title, s.preacher, s.overview, sv.started_at
  from sermon_summaries s
  join church_followers f on f.church_id = s.church_id and f.user_id = auth.uid()
  join churches c on c.id = s.church_id
  join services sv on sv.id = s.service_id
  where s.status = 'published'
  order by sv.started_at desc
$$;
revoke all on function public.member_sermons() from public, anon;
grant execute on function public.member_sermons() to authenticated;

create or replace function public.member_sermon(p_id uuid)
returns table (id uuid, church_name text, title text, preacher text, overview text, key_points jsonb, reflection_questions jsonb, scriptures jsonb, preached_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, c.name, s.title, s.preacher, s.overview, s.key_points, s.reflection_questions, s.scriptures, sv.started_at
  from sermon_summaries s
  join church_followers f on f.church_id = s.church_id and f.user_id = auth.uid()
  join churches c on c.id = s.church_id
  join services sv on sv.id = s.service_id
  where s.id = p_id and s.status = 'published'
$$;
revoke all on function public.member_sermon(uuid) from public, anon;
grant execute on function public.member_sermon(uuid) to authenticated;
