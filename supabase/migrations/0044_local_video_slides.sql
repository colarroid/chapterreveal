-- Videos played from the computer (decided 2026-10-25, Paid plan).
--
-- A "local_video" slide is a video file on the media desk's computer: it's
-- never uploaded. The slide keeps the file's name and how it plays (in
-- slides.body as JSON, lib/slides/local-video.ts); the console hands the file
-- to the projector window in the same browser, which plays it from disk.
-- Outputs on other machines go blank meanwhile. With no file stored, it
-- doesn't count against the plan's pictures and videos, and never expires.
--
-- Run after 0041. Paste into the Supabase SQL editor and run once. Safe to
-- run again.

alter table public.slides drop constraint if exists slides_kind_check;
alter table public.slides drop constraint if exists slides_media_check;
alter table public.slides add constraint slides_kind_check check (kind in ('text', 'countdown', 'clock', 'local_video', 'image', 'video'));
alter table public.slides add constraint slides_media_check
  check ((kind in ('text', 'countdown', 'clock', 'local_video') and image_url is null) or (kind in ('image', 'video') and image_url is not null));

-- No file stored: no Free plan count, no expiry (as 0041, with local_video).
create or replace function public.slide_media_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare lim integer;
begin
  if new.kind in ('text', 'countdown', 'clock', 'local_video') then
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

-- Videos from the computer are on the Paid plan, like uploaded ones (as 0023, with local_video).
create or replace function public.slide_picture_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare cap integer;
begin
  if new.kind = 'video' and tg_op = 'INSERT' and public.plan_limit(new.church_id, 'video_slide') = 0 then
    raise exception 'Video slides are on the Paid plan. Upload pictures instead, or upgrade.' using errcode = 'P0001';
  end if;
  if new.kind = 'local_video' and tg_op = 'INSERT' and public.plan_limit(new.church_id, 'video_slide') = 0 then
    raise exception 'Videos from this computer are on the Paid plan.' using errcode = 'P0001';
  end if;
  if new.kind = 'image' then
    if jsonb_typeof(new.images) <> 'array' or jsonb_array_length(new.images) = 0 then
      raise exception 'A picture slide needs at least one picture.' using errcode = 'P0001';
    end if;
    cap := public.plan_limit(new.church_id, 'slide_images');
    if cap is not null and jsonb_array_length(new.images) > cap then
      raise exception 'Your plan allows % pictures on one slide.', cap using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
