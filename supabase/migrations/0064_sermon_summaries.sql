-- Sermon summaries, stage 1 (2026-11-05): after a service the AI drafts a
-- summary of the sermon, and a pastor or church admin edits and approves it.
-- Nothing here is visible outside the church: members of the public and the
-- congregation come in a later stage, and only ever see approved summaries.

-- Who can approve: every admin, and any operator an admin names.
alter table public.church_members
  add column if not exists can_approve_sermons boolean not null default false;

create or replace function public.can_approve_sermons(p_church uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from church_members
    where church_id = p_church and user_id = auth.uid() and (role = 'admin' or can_approve_sermons)
  )
$$;
revoke all on function public.can_approve_sermons(uuid) from public, anon;
grant execute on function public.can_approve_sermons(uuid) to authenticated, service_role;

create or replace function public.set_sermon_approver(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_church_admin(public.my_church_id()) then
    raise exception 'Only a church admin can change this' using errcode = '42501';
  end if;
  update church_members set can_approve_sermons = p_on
   where church_id = public.my_church_id() and user_id = p_user;
end;
$$;
revoke all on function public.set_sermon_approver(uuid, boolean) from public, anon;
grant execute on function public.set_sermon_approver(uuid, boolean) to authenticated;

create table public.sermon_summaries (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null unique references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published')),
  title text not null,
  -- Never filled in by the AI: required before publishing.
  preacher text,
  overview text not null,
  key_points jsonb not null default '[]',
  reflection_questions jsonb not null default '[]',
  -- The verses shown in the service, in order, with their words as they were
  -- on screen: [{ label, translation, text, credit }].
  scriptures jsonb not null default '[]',
  -- Set on the first edit by a person, after which the AI never rewrites it.
  edited_at timestamptz,
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_has_preacher check (status <> 'published' or (published_at is not null and length(trim(coalesce(preacher, ''))) > 0))
);
create index sermon_summaries_church on public.sermon_summaries(church_id, created_at desc);

alter table public.sermon_summaries enable row level security;

create policy "members read their sermons" on public.sermon_summaries
  for select using (church_id = public.my_church_id());

-- The console that ends a service saves the AI's draft.
create policy "members add drafts" on public.sermon_summaries
  for insert with check (
    church_id = public.my_church_id()
    and status = 'draft' and edited_at is null and published_at is null
    and exists (select 1 from services s where s.id = service_id and s.church_id = church_id)
  );

-- A service carried on and ended again: an untouched draft is written afresh.
create policy "members refresh untouched drafts" on public.sermon_summaries
  for update
  using (church_id = public.my_church_id() and status = 'draft' and edited_at is null)
  with check (church_id = public.my_church_id() and status = 'draft' and edited_at is null and published_at is null);

create policy "approvers edit and publish" on public.sermon_summaries
  for update
  using (public.can_approve_sermons(church_id))
  with check (public.can_approve_sermons(church_id));

grant select, insert, update on public.sermon_summaries to authenticated;
grant select, insert, update, delete on public.sermon_summaries to service_role;

-- Drafts nobody has approved after two days: one reminder each, to everyone
-- who can approve. The daily job only (service role).
create or replace function public.sermon_reminders_due()
returns table (id uuid, title text, church_name text, emails text[])
language sql stable security definer set search_path = public as $$
  select s.id, s.title, c.name, array_agg(u.email::text)
  from sermon_summaries s
  join churches c on c.id = s.church_id
  join church_members m on m.church_id = s.church_id and (m.role = 'admin' or m.can_approve_sermons)
  join auth.users u on u.id = m.user_id
  where s.status = 'draft' and s.reminded_at is null
    and s.created_at < now() - interval '2 days'
    and u.email is not null
  group by s.id, s.title, c.name
$$;
revoke all on function public.sermon_reminders_due() from public, anon, authenticated;
grant execute on function public.sermon_reminders_due() to service_role;
