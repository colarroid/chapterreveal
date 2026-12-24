-- Slides → Every service: one presentation per church that holds the parts
-- every service has (Welcome, First timers, Offering, Announcements,
-- Birthdays, Prayer, Closing), filled in once and shown from the top of the
-- Slides page, or offered when that part is heard starting.
--
-- Free on every plan: it doesn't count as one of the church's presentations,
-- and holds up to 40 slides whatever the plan. Which part a slide is for is
-- in its page (slides.canvas → made.moment, src/lib/slides/canvas.ts).
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

alter table public.slide_decks add column if not exists every_service boolean not null default false;

-- One each.
create unique index if not exists slide_decks_every_service on public.slide_decks(church_id) where every_service;

create or replace function public.slide_deck_rules()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare cap integer;
begin
  if new.every_service then return new; end if;
  cap := public.plan_limit(new.church_id, 'deck');
  if cap is not null and (select count(*) from slide_decks where church_id = new.church_id and not every_service) >= cap then
    raise exception 'The Free plan has up to % presentations. Delete one to make another, or upgrade.', cap using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.deck_slide_rules()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare cap integer;
begin
  if new.deck_id is null or (tg_op = 'UPDATE' and new.deck_id is not distinct from old.deck_id) then return new; end if;
  if exists (select 1 from slide_decks where id = new.deck_id and every_service) then
    if (select count(*) from slides where deck_id = new.deck_id) >= 40 then
      raise exception 'Every service has up to 40 slides. Take some off first.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  cap := public.plan_limit(new.church_id, 'deck_slides');
  if cap is not null and (select count(*) from slides where deck_id = new.deck_id) >= cap then
    raise exception 'A presentation on the Free plan has up to % slides. Start another presentation, or upgrade.', cap using errcode = 'P0001';
  end if;
  return new;
end;
$$;
