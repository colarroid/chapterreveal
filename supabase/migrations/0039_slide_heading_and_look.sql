-- Text slides: a heading on screen, and a presentation's look.
--
-- 1. slides.heading: whether a text slide's name ("Welcome") shows on the
--    screen above its lines, not only in the list.
-- 2. slide_decks.look: which of the church's two looks (Design) its text
--    slides wear: the scripture look (as before) or the songs look.
--
-- Run after 0033. Paste into the Supabase SQL editor and run once. Safe to
-- run again.

alter table public.slides add column if not exists heading boolean not null default false;
alter table public.slide_decks add column if not exists look text not null default 'scripture';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'slide_decks_look_check') then
    alter table public.slide_decks add constraint slide_decks_look_check check (look in ('scripture', 'songs'));
  end if;
end $$;
