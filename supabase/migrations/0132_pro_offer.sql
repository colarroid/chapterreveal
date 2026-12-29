-- 0132: three months of Pro, free, for churches on the Free plan.
--
-- A church admin coming back to the app on the Free plan is offered three
-- months of Pro (app/(app)/pro-offer.tsx). Claiming checks and saves their
-- name and phone and the church's name and address, and records the claim,
-- once for each church. It doesn't change the plan: the team messages them
-- on WhatsApp and turns Pro on from the admin site.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.pro_offer_claims (
  church_id uuid primary key references public.churches(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  first_name text not null,
  last_name text not null,
  phone text not null,
  claimed_at timestamptz not null default now()
);
create index if not exists pro_offer_claims_user on public.pro_offer_claims(user_id);
alter table public.pro_offer_claims enable row level security;
-- Read on the admin site; written only by claim_pro_offer below.
drop policy if exists "platform admins see offer claims" on public.pro_offer_claims;
create policy "platform admins see offer claims" on public.pro_offer_claims for select using (public.is_platform_admin());
revoke all on public.pro_offer_claims from anon, authenticated;
grant select on public.pro_offer_claims to authenticated;
grant all on public.pro_offer_claims to service_role;

/**
 * Where the caller's church stands with the offer: {"state": "open", "phone":
 * theirs} to offer it, {"state": "claimed"} once claimed and still on Free,
 * or null: not an admin, on Pro, set up less than 12 hours ago (their first
 * visit), or in a service now.
 */
create or replace function public.pro_offer()
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from pro_offer_claims o where o.church_id = c.id) then jsonb_build_object('state', 'claimed')
    when c.created_at < now() - interval '12 hours'
      and not exists (select 1 from services s where s.church_id = c.id and s.ended_at is null and s.started_at > now() - interval '12 hours')
      then jsonb_build_object('state', 'open', 'phone', (select p.phone from profiles p where p.id = auth.uid()))
    end
  from church_members m join churches c on c.id = m.church_id
  where m.user_id = auth.uid() and m.role = 'admin' and public.church_plan(c.id) = 'free'
  limit 1
$$;
revoke all on function public.pro_offer() from public, anon;
grant execute on function public.pro_offer() to authenticated;

/** Claims the offer for the caller's church, saving what they confirmed. */
create or replace function public.claim_pro_offer(
  p_first text, p_last text, p_phone text, p_church_name text, p_country text, p_region text, p_street text)
returns void language plpgsql security definer set search_path = public as $$
declare
  church uuid;
begin
  select m.church_id into church from church_members m where m.user_id = auth.uid() and m.role = 'admin' limit 1;
  if church is null then
    raise exception 'Only a church admin can claim this.' using errcode = 'P0001';
  end if;
  if church_plan(church) <> 'free' then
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

  update profiles set first_name = left(trim(p_first), 80), last_name = left(trim(p_last), 80), phone = trim(p_phone), updated_at = now()
  where id = auth.uid();
  -- churches_check_identity (0048) refuses another church's name, and undoes the claim with it.
  update churches set name = left(trim(p_church_name), 120), country_code = p_country, region = left(trim(p_region), 80), street_address = left(trim(p_street), 200)
  where id = church;
end;
$$;
revoke all on function public.claim_pro_offer(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.claim_pro_offer(text, text, text, text, text, text, text) to authenticated;
