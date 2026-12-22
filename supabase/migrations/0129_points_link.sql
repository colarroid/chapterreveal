-- Sermon points on a link of their own (/screen/<address>/points, and
-- .../points/lower as a subtitle over a camera), and the church's choice of
-- whether points also go on the main screen. New Heritage asked for both on
-- 2026-12-06: scripture on the projector, the points on the livestream.
--
-- The point up is kept beside the screen's slide, as the announcement is
-- (0089), so a verse and a point can be up at once on different screens:
-- { slide, id, at } while one is up, { off, id, at } once it's down.
-- points_on_main: on (as it always was) unless the church turns it off, from
-- the console, by any of its operators ("members drive screen", 0001).
--
-- Run after 0128. Safe to run again.

alter table public.screens add column if not exists points jsonb;
alter table public.screens drop constraint if exists screens_points_size;
alter table public.screens add constraint screens_points_size check (points is null or octet_length(points::text) <= 32000);
alter table public.screens add column if not exists points_on_main boolean not null default true;

-- What the output page reads (anyone with the link): the slide, the announcement and the point.
create or replace function public.screen_state(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('payload', payload, 'ticker', ticker, 'points', points) from screens where token = p_token
$$;
grant execute on function public.screen_state(text) to anon, authenticated;
