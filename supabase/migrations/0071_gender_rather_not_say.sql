-- Members can choose not to give their gender (2026-11-06). Stored as
-- 'unspecified', so they aren't asked again; they get messages to all members,
-- and none sent to men or women only.

alter table public.church_followers drop constraint if exists church_followers_gender_check;
alter table public.church_followers
  add constraint church_followers_gender_check check (gender in ('male', 'female', 'unspecified'));

create or replace function public.join_church(p_slug text, p_gender text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_church uuid;
  v_gender text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select c.id into v_church from churches c where c.member_slug = lower(trim(p_slug));
  if v_church is null then
    raise exception 'That church link is not recognised' using errcode = 'P0002';
  end if;
  select coalesce(p_gender, u.raw_user_meta_data->>'gender') into v_gender from auth.users u where u.id = auth.uid();
  if v_gender is not null and v_gender not in ('male', 'female', 'unspecified') then v_gender := null; end if;
  insert into church_followers (church_id, user_id, gender) values (v_church, auth.uid(), v_gender)
    on conflict (church_id, user_id) do update set gender = coalesce(excluded.gender, church_followers.gender);
  return v_church;
end $$;

create or replace function public.set_my_gender(p_gender text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_gender not in ('male', 'female', 'unspecified') then
    raise exception 'Choose an option' using errcode = '22023';
  end if;
  update church_followers set gender = p_gender where user_id = auth.uid();
end $$;
