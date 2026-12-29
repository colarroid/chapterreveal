-- 0133: claims of the three free months (0132) on the admin site.
--
-- admin_pro_offer_claims lists them for the admin site's Claims page, each
-- waiting (still on Free since claiming), on, or ended. Turning one on is
-- admin_set_church_plan (0045), there or on the church's own page.
--
-- And pro_offer said "claimed" to a church whose three months had come and
-- gone, so the upgrade page would have promised to turn them on again. Now
-- it says so only while the claim waits.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

/** Where a claim stands: 'waiting', 'on', or 'ended' (it was turned on, and isn't now). */
create or replace function public.pro_offer_status(p_church uuid, p_claimed timestamptz)
returns text language sql stable security definer set search_path = public as $$
  select case
    when church_plan(p_church) = 'paid' then 'on'
    when exists (select 1 from church_plans p where p.church_id = p_church and p.updated_at > p_claimed) then 'ended'
    else 'waiting' end
$$;
revoke all on function public.pro_offer_status(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.admin_pro_offer_claims()
returns table(church_id uuid, church_name text, street_address text, region text, country_code text,
              first_name text, last_name text, phone text, email text, claimed_at timestamptz, status text, paid_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
    select c.id, c.name, c.street_address, c.region, c.country_code,
           o.first_name, o.last_name, o.phone, u.email::text, o.claimed_at, public.pro_offer_status(c.id, o.claimed_at), p.paid_until
    from pro_offer_claims o
    join churches c on c.id = o.church_id
    left join auth.users u on u.id = o.user_id
    left join church_plans p on p.church_id = c.id
    order by o.claimed_at desc;
end;
$$;
revoke all on function public.admin_pro_offer_claims() from public, anon;
grant execute on function public.admin_pro_offer_claims() to authenticated;

/** As 0132, "claimed" only while the claim waits to be turned on. */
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
  where m.user_id = auth.uid() and m.role = 'admin' and public.church_plan(c.id) = 'free'
  limit 1
$$;
revoke all on function public.pro_offer() from public, anon;
grant execute on function public.pro_offer() to authenticated;
