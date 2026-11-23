-- Churches sign up from Nigeria, the United States and Canada only, for now
-- (lib/geo.ts SIGNUP_COUNTRIES). The sign-up pages offer just these; this is
-- the lock behind them. Churches already elsewhere are untouched, and
-- members and invited team members can join from anywhere.
--
-- create_church as in 0085, with the country check added. Run after 0092.
-- Safe to run again.

create or replace function public.create_church(p_name text, p_country text, p_region text, p_street text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church uuid;
  v_address text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from church_members where user_id = auth.uid()) then
    raise exception 'This account already belongs to a church';
  end if;
  if coalesce(upper(trim(p_country)), '') !~ '^[A-Z]{2}$' then
    raise exception 'Choose a country';
  end if;
  if upper(trim(p_country)) not in ('NG', 'US', 'CA') then
    raise exception 'ReedArk is open to churches in Nigeria, the United States and Canada for now.';
  end if;
  if coalesce(trim(p_region), '') = '' then
    raise exception 'Choose a state';
  end if;
  insert into churches (name, created_by, country_code, region, street_address)
  values (trim(p_name), auth.uid(), upper(trim(p_country)), trim(p_region), nullif(trim(coalesce(p_street, '')), ''))
  returning id into v_church;
  insert into church_members (church_id, user_id, role) values (v_church, auth.uid(), 'admin');
  begin
    v_address := public.screen_address_for(p_name);
    insert into screens (church_id, token) values (v_church, v_address);
  exception when others then
    insert into screens (church_id) values (v_church);
  end;
  return v_church;
end $$;
