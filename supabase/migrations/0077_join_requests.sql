-- 0077: one church, set up once.
--
-- Churches were set up twice: a second member of the team signed up, had no
-- invite, and the only way in was "Create church" (CLC Maryland, Sons of God
-- is Zion as "SOGIZ"). Now, before a church is created, churches with a
-- similar name are offered (similar_churches), and someone can ask to join
-- one instead (request_to_join). The church's admins are emailed, and
-- approve or decline in Settings, Media team (church_join_requests,
-- answer_join_request). Approving makes them an operator.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create extension if not exists pg_trgm with schema extensions;

-- A church's name reduced to what tells it apart, for finding look-alikes:
-- lower case, no punctuation, without words every church name has. (Not
-- church_name_key from 0048, which the exact-name check uses.)
create or replace function public.church_match_key(p text)
returns text language sql immutable set search_path = public as $$
  select trim(regexp_replace(
    regexp_replace(lower(coalesce(p, '')), '[^a-z0-9 ]+', ' ', 'g'),
    '\m(the|church|churches|inc|ltd|ministry|ministries|international|intl|global|worldwide|parish|of|and)\M', ' ', 'g'))
$$;

-- The initials of a name's words ("Sons of God is Zion": "sogiz"), and a
-- name written as one word ("SOGIZ": "sogiz").
create or replace function public.church_initials(p text)
returns text language sql immutable set search_path = public as $$
  select coalesce(string_agg(left(w, 1), '' order by n), '')
  from regexp_split_to_table(trim(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9 ]+', ' ', 'g')), '\s+') with ordinality as t(w, n)
  where w <> '' and w not in ('the', 'church', 'inc', 'ltd')
$$;

create or replace function public.church_compact(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '', 'g')
$$;

/**
 * Churches already on ReedArk that a name being set up might be: the same
 * name, a close spelling, one name inside the other ("RCCG" and "RCCG
 * Gethsemane L16", or "clcmarylandlagos@gmail.com"), or one the initials of
 * the other ("SOGIZ"). In the same country when one is given. Name, state
 * and country only.
 */
create or replace function public.similar_churches(p_name text, p_country text default null)
returns table (id uuid, name text, region text, country_code text)
language sql stable security definer set search_path = public, extensions as $$
  with q as (
    select church_match_key(p_name) as k, church_initials(p_name) as i, church_compact(p_name) as c
  )
  select ch.id, ch.name, ch.region, ch.country_code
  from churches ch, q
  where auth.uid() is not null
    and length(q.c) >= 2
    and (p_country is null or ch.country_code is null or ch.country_code = upper(trim(p_country)))
    and (
      church_match_key(ch.name) = q.k
      or (length(q.k) >= 3 and similarity(church_match_key(ch.name), q.k) >= 0.45)
      or (length(q.k) >= 3 and length(church_match_key(ch.name)) >= 3
          and (position(q.k in church_match_key(ch.name)) > 0 or position(church_match_key(ch.name) in q.k) > 0))
      or (length(q.c) >= 3 and church_initials(ch.name) = q.c)
      or (length(church_compact(ch.name)) >= 3 and q.i = church_compact(ch.name))
      -- Written as one word, or as an email address ("clcmarylandlagos@gmail.com").
      or (length(church_compact(ch.name)) >= 6 and position(church_compact(ch.name) in q.c) > 0)
      or (length(q.c) >= 6 and position(q.c in church_compact(ch.name)) > 0)
    )
  order by similarity(church_match_key(ch.name), q.k) desc, ch.created_at
  limit 5
$$;
revoke all on function public.similar_churches(text, text) from public, anon;
grant execute on function public.similar_churches(text, text) to authenticated;

-- One open request per person.
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id)
);
create index if not exists join_requests_church on public.join_requests(church_id);
alter table public.join_requests enable row level security;
drop policy if exists "people see their own request" on public.join_requests;
create policy "people see their own request" on public.join_requests for select using (user_id = auth.uid());
drop policy if exists "people withdraw their own request" on public.join_requests;
create policy "people withdraw their own request" on public.join_requests for delete using (user_id = auth.uid());
grant select, delete on public.join_requests to authenticated;
grant all on public.join_requests to service_role;

/** Ask to join a church (replacing any earlier request). Returns the request. */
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
  on conflict (user_id) do update set church_id = excluded.church_id, created_at = now()
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.request_to_join(uuid) from public, anon;
grant execute on function public.request_to_join(uuid) to authenticated;

/** This person's open request, with the church's name. */
create or replace function public.my_join_request()
returns table (id uuid, church_id uuid, church_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.church_id, c.name, r.created_at
  from join_requests r join churches c on c.id = r.church_id
  where r.user_id = auth.uid()
$$;
revoke all on function public.my_join_request() from public, anon;
grant execute on function public.my_join_request() to authenticated;

/** For a church's admins: who has asked to join. */
create or replace function public.church_join_requests()
returns table (id uuid, user_id uuid, email text, first_name text, last_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.user_id, u.email::text, coalesce(p.first_name, ''), coalesce(p.last_name, ''), r.created_at
  from join_requests r
  join church_members me on me.church_id = r.church_id and me.user_id = auth.uid() and me.role = 'admin'
  join auth.users u on u.id = r.user_id
  left join profiles p on p.id = r.user_id
  order by r.created_at
$$;
revoke all on function public.church_join_requests() from public, anon;
grant execute on function public.church_join_requests() to authenticated;

/** An admin approves (they join as an operator) or declines. */
create or replace function public.answer_join_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v join_requests;
begin
  select * into v from join_requests where id = p_request for update;
  if not found then
    raise exception 'That request has already been answered';
  end if;
  if not exists (select 1 from church_members where church_id = v.church_id and user_id = auth.uid() and role = 'admin') then
    raise exception 'Only this church''s admins can answer it';
  end if;
  if p_accept and not exists (select 1 from church_members where user_id = v.user_id) then
    insert into church_members (church_id, user_id, role) values (v.church_id, v.user_id, 'operator');
  end if;
  delete from join_requests where id = v.id;
end $$;
revoke all on function public.answer_join_request(uuid, boolean) from public, anon;
grant execute on function public.answer_join_request(uuid, boolean) to authenticated;

-- Joining a church by any route ends a request still open.
create or replace function public.join_requests_done() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from join_requests where user_id = new.user_id;
  return new;
end $$;
drop trigger if exists join_requests_done on public.church_members;
create trigger join_requests_done after insert on public.church_members for each row execute function public.join_requests_done();
