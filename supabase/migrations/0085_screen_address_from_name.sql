-- A new church gets its own output address straight away, made from its
-- name ("Grace Assembly" -> grace-assembly-7k2m), instead of a long random
-- one: easy to type into vMix and the projector from the first service.
-- The four characters at the end keep it from being guessed (whoever has
-- the address can watch the screen, 0043). An admin can still change it in
-- Settings (set_screen_address). Churches that exist keep theirs: their
-- screens are already set up with it.

create or replace function public.screen_address_for(p_name text)
returns text
language plpgsql
volatile
-- gen_random_bytes is pgcrypto's, in the extensions schema.
set search_path = public, extensions
as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  base text;
  candidate text;
  suffix text;
  b bytea;
begin
  -- Tone and accent marks typed separately (Yoruba's Ọ̀yọ́) go first, then letters with them built in.
  base := lower(translate(regexp_replace(coalesce(p_name, ''), '[\u0300-\u036f]', '', 'g'),
    'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñẸẹỌọṢṣ',
    'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnEeOoSs'));
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := regexp_replace(base, '^-+|-+$', '', 'g');
  base := regexp_replace(base, '^the-', '');
  base := left(base, 35);
  base := regexp_replace(base, '-+$', '');
  if base = '' then base := 'church'; end if;
  for i in 1..10 loop
    b := gen_random_bytes(4);
    suffix := '';
    for j in 0..3 loop
      suffix := suffix || substr(alphabet, (get_byte(b, j) % length(alphabet)) + 1, 1);
    end loop;
    candidate := base || '-' || suffix;
    if not exists (select 1 from screens where token = candidate) then
      return candidate;
    end if;
  end loop;
  return encode(gen_random_bytes(18), 'hex');
end;
$$;
revoke all on function public.screen_address_for(text) from public, anon, authenticated;

create or replace function public.create_church(p_name text, p_country text, p_region text, p_street text DEFAULT NULL::text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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
  if coalesce(trim(p_region), '') = '' then
    raise exception 'Choose a state';
  end if;
  insert into churches (name, created_by, country_code, region, street_address)
  values (trim(p_name), auth.uid(), upper(trim(p_country)), trim(p_region), nullif(trim(coalesce(p_street, '')), ''))
  returning id into v_church;
  insert into church_members (church_id, user_id, role) values (v_church, auth.uid(), 'admin');
  -- The output address from the church's name; a random one if that ever fails, so signing up never does.
  begin
    v_address := public.screen_address_for(p_name);
    insert into screens (church_id, token) values (v_church, v_address);
  exception when others then
    insert into screens (church_id) values (v_church);
  end;
  return v_church;
end $function$;
