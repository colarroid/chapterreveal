-- Designed slides (canvas): a page the church lays out itself, with words,
-- pictures and shapes placed freely (lib/slides/canvas.ts). The page is kept
-- as JSON in slides.canvas; the app reads it through parseCanvas, which keeps
-- only what a page may hold and pictures from this app's own storage.
--
-- Like text slides, a designed slide stores no file of its own in image_url:
-- it doesn't count against the Free plan's picture slides and never expires.
--
-- Run after 0087. Safe to run again.

alter table public.slides add column if not exists canvas jsonb;

alter table public.slides drop constraint if exists slides_canvas_size;
alter table public.slides add constraint slides_canvas_size check (canvas is null or octet_length(canvas::text) <= 200000);

alter table public.slides drop constraint if exists slides_kind_check;
alter table public.slides drop constraint if exists slides_media_check;
alter table public.slides add constraint slides_kind_check check (kind in ('text', 'countdown', 'clock', 'local_video', 'canvas', 'image', 'video'));
alter table public.slides add constraint slides_media_check
  check ((kind in ('text', 'countdown', 'clock', 'local_video', 'canvas') and image_url is null) or (kind in ('image', 'video') and image_url is not null));

-- No file stored: no Free plan count, no expiry (as 0044, with canvas).
create or replace function public.slide_media_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare lim integer;
begin
  if new.kind in ('text', 'countdown', 'clock', 'local_video', 'canvas') then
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
