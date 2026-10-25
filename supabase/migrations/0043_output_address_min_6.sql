-- Output addresses (the screen link vMix and the projector open) are at
-- least 6 characters (decided 2026-10-25): anyone who guesses an address can
-- watch that church's screen, and a 3-letter one is easy to guess. Addresses
-- already set stay as they are; only new ones must be 6 or longer.
--
-- Paste into the Supabase SQL editor and run once.

create or replace function public.set_screen_address(p_address text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v text := lower(trim(coalesce(p_address, '')));
begin
  if not public.is_church_admin(public.my_church_id()) then
    raise exception 'Only a church admin can change the output address';
  end if;
  if v !~ '^[a-z0-9][a-z0-9-]{4,38}[a-z0-9]$' then
    raise exception 'Use 6 to 40 lower-case letters, numbers or hyphens, starting and ending with a letter or number.' using errcode = 'P0001';
  end if;
  if exists (select 1 from screens where token = v and church_id <> public.my_church_id()) then
    raise exception 'That address is taken. Try another.' using errcode = 'P0001';
  end if;
  update screens set token = v where church_id = public.my_church_id();
  return v;
end;
$$;
revoke all on function public.set_screen_address(text) from public, anon;
grant execute on function public.set_screen_address(text) to authenticated;
