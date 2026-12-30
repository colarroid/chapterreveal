-- 0134: showing the three-months offer (0132) to someone it isn't for, to
-- see it as churches do. A person in pro_offer_previews is offered it until
-- `until`, whatever their church's plan. Claiming then records the claim, so
-- the email and the admin site's Claims page can be seen working, but leaves
-- their details, the church's and its plan alone, and ends the preview.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.pro_offer_previews (
  user_id uuid primary key references auth.users(id) on delete cascade,
  until timestamptz not null
);
alter table public.pro_offer_previews enable row level security;
revoke all on public.pro_offer_previews from anon, authenticated;
grant all on public.pro_offer_previews to service_role;

/** As 0133, and open to anyone previewing it. */
create or replace function public.pro_offer()
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when o.church_id is not null then
      case when public.pro_offer_status(c.id, o.claimed_at) = 'waiting' then jsonb_build_object('state', 'claimed') end
    when c.created_at < now() - interval '12 hours'
      and not exists (select 1 from services s where s.church_id = c.id and s.ended_at is null and s.started_at > now() - interval '12 hours')
      then jsonb_build_object('state', 'open', 'phone', (select p.phone from profiles p where p.id = auth.uid()))
    end
  from church_members m
  join churches c on c.id = m.church_id
  left join pro_offer_claims o on o.church_id = c.id
  where m.user_id = auth.uid() and m.role = 'admin'
    and (public.church_plan(c.id) = 'free' or exists (select 1 from pro_offer_previews v where v.user_id = auth.uid() and v.until > now()))
  limit 1
$$;
revoke all on function public.pro_offer() from public, anon;
grant execute on function public.pro_offer() to authenticated;

/** Claims the offer for the caller's church, saving what they confirmed (as 0132), unless it's a preview. */
create or replace function public.claim_pro_offer(
  p_first text, p_last text, p_phone text, p_church_name text, p_country text, p_region text, p_street text)
returns void language plpgsql security definer set search_path = public as $$
declare
  church uuid;
  preview boolean := exists (select 1 from pro_offer_previews v where v.user_id = auth.uid() and v.until > now());
begin
  select m.church_id into church from church_members m where m.user_id = auth.uid() and m.role = 'admin' limit 1;
  if church is null then
    raise exception 'Only a church admin can claim this.' using errcode = 'P0001';
  end if;
  if church_plan(church) <> 'free' and not preview then
    raise exception 'Your church is already on Pro.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_first), '') = '' or coalesce(trim(p_last), '') = '' then
    raise exception 'Enter your first and last name.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_phone), '') !~ '^\+?[0-9 ()-]{7,20}$' then
    raise exception 'Enter a phone number we can reach on WhatsApp.' using errcode = 'P0001';
  end if;
  if coalesce(p_country, '') !~ '^[A-Z]{2}$' or coalesce(trim(p_region), '') = '' or char_length(coalesce(trim(p_street), '')) < 5 then
    raise exception 'Enter your church''s full address.' using errcode = 'P0001';
  end if;

  -- Claimed already, by them or another admin: nothing more to do.
  insert into pro_offer_claims (church_id, user_id, first_name, last_name, phone)
  values (church, auth.uid(), left(trim(p_first), 80), left(trim(p_last), 80), trim(p_phone))
  on conflict (church_id) do nothing;
  if not found then
    raise exception 'Your church has already claimed this. We''ll be in touch on WhatsApp.' using errcode = 'P0001';
  end if;

  if preview then
    delete from pro_offer_previews where user_id = auth.uid();
    return;
  end if;

  update profiles set first_name = left(trim(p_first), 80), last_name = left(trim(p_last), 80), phone = trim(p_phone), updated_at = now()
  where id = auth.uid();
  -- churches_check_identity (0048) refuses another church's name, and undoes the claim with it.
  update churches set name = left(trim(p_church_name), 120), country_code = p_country, region = left(trim(p_region), 80), street_address = left(trim(p_street), 200)
  where id = church;
end;
$$;
revoke all on function public.claim_pro_offer(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.claim_pro_offer(text, text, text, text, text, text, text) to authenticated;
