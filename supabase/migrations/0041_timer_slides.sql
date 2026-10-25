-- Countdown and clock slides.
--
-- Two more kinds of slide beside text, picture and video: a countdown
-- (to a time of day, or for so many minutes from when it goes up) and a
-- clock. Their settings live in slides.body as JSON (lib/slides/timer.ts).
-- Like text slides they have no file, don't count against the Free plan's
-- pictures and videos, and never expire.
--
-- Run after 0021. Paste into the Supabase SQL editor and run once. Safe to
-- run again.

alter table public.slides drop constraint if exists slides_kind_check;
alter table public.slides drop constraint if exists slides_media_check;
alter table public.slides add constraint slides_kind_check check (kind in ('text', 'countdown', 'clock', 'image', 'video'));
alter table public.slides add constraint slides_media_check
  check ((kind in ('text', 'countdown', 'clock') and image_url is null) or (kind in ('image', 'video') and image_url is not null));

create or replace function public.slide_media_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare lim integer;
begin
  if new.kind in ('text', 'countdown', 'clock') then
    new.expires_at := null;
    return new;
  end if;
  lim := public.plan_limit(new.church_id, 'slide');
  if lim is null then
    new.expires_at := null;
    return new;
  end if;
  if (select count(*) from slides where church_id = new.church_id and kind in ('image', 'video') and (expires_at is null or expires_at > now())) >= lim then
    raise exception 'The Free plan keeps % picture and video slides at a time. Delete one, or upgrade to keep more.', lim using errcode = 'P0001';
  end if;
  new.expires_at := now() + interval '7 days';
  return new;
end;
$$;

create or replace function public.slide_plan_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.plan = 'paid' then
    update slides set expires_at = null where church_id = new.church_id;
  else
    update slides set expires_at = now() + interval '7 days'
      where church_id = new.church_id and kind in ('image', 'video') and expires_at is null;
  end if;
  return new;
end;
$$;
