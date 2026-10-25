-- 0048: a church can be told apart from every other; platform admins are made
-- in SQL only; unconfirmed accounts are deleted after 24 hours.
-- Many churches share a denomination's name ("RCCG", "Winners"), so a new
-- church needs a street address, and no two churches may have the same name
-- (ignoring case, spaces and punctuation): the second one adds its branch or
-- area. Churches already on ReedArk keep their names; the rules apply when a
-- church is created or its name or address is changed.
-- Run after 0047. Safe to re-run.

-- "RCCG Jesus House, Lekki" -> "rccgjesushouselekki".
create or replace function public.church_name_key(p_name text)
returns text language sql immutable as $$
  select regexp_replace(lower(coalesce(p_name, '')), '[^[:alnum:]]+', '', 'g')
$$;

create or replace function public.churches_check_identity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Stray punctuation and spaces at either end ("Clc,").
  new.name := regexp_replace(trim(new.name), '^[[:space:],.;:_-]+|[[:space:],.;:_-]+$', '', 'g');
  new.street_address := nullif(trim(coalesce(new.street_address, '')), '');

  if tg_op = 'INSERT' or new.name is distinct from old.name then
    if char_length(new.name) < 3 or public.church_name_key(new.name) = '' then
      raise exception 'Enter your church''s full name';
    end if;
    if exists (select 1 from churches c where c.id <> new.id and public.church_name_key(c.name) = public.church_name_key(new.name)) then
      raise exception 'A church called "%" is already on ReedArk. Add your branch or area to the name, for example "% Lekki". If it is your church, ask its admin for an invite code instead.', new.name, new.name;
    end if;
  end if;

  if (tg_op = 'INSERT' or new.street_address is distinct from old.street_address) and char_length(coalesce(new.street_address, '')) < 5 then
    raise exception 'Enter your church''s street address';
  end if;
  return new;
end $$;

drop trigger if exists churches_check_identity on public.churches;
create trigger churches_check_identity
  before insert or update of name, street_address on public.churches
  for each row execute function public.churches_check_identity();

-- ---------------------------------------------------------------------------
-- Platform admins are made by hand in SQL only; the admin site's button and
-- the function behind it are gone. To make one:
--   insert into platform_admins (user_id)
--   select id from auth.users where lower(email) = 'someone@example.com';
-- To remove one:
--   delete from platform_admins
--   where user_id = (select id from auth.users where lower(email) = 'someone@example.com');
drop function if exists public.admin_set_platform_admin(uuid, boolean);

-- ---------------------------------------------------------------------------
-- An account whose email isn't confirmed within 24 hours is deleted, so the
-- user list holds real people. Never one that belongs to a church, created
-- one, or is a platform admin. Runs every hour on the database's scheduler.

create or replace function public.delete_unconfirmed_accounts()
returns integer language plpgsql security definer set search_path = public, auth as $$
declare
  gone integer;
begin
  with stale as (
    select u.id from auth.users u
    where u.email_confirmed_at is null
      and u.created_at < now() - interval '24 hours'
      and not exists (select 1 from church_members m where m.user_id = u.id)
      and not exists (select 1 from churches c where c.created_by = u.id)
      and not exists (select 1 from platform_admins a where a.user_id = u.id)
      and not exists (select 1 from church_invites i where i.created_by = u.id or i.used_by = u.id)
      and not exists (select 1 from services s where s.started_by = u.id)
  ), deleted as (
    delete from auth.users u using stale where u.id = stale.id returning 1
  )
  select count(*) into gone from deleted;
  return gone;
end $$;

revoke all on function public.delete_unconfirmed_accounts() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule('delete-unconfirmed-accounts') where exists (select 1 from cron.job where jobname = 'delete-unconfirmed-accounts');
select cron.schedule('delete-unconfirmed-accounts', '17 * * * *', 'select public.delete_unconfirmed_accounts()');
