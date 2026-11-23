-- 0097: slide cues learn before they act.
--
-- Nothing goes on the screen by itself yet, and operators see nothing of it:
-- it's for ReedArk to measure. During a service the AI only guesses (api/
-- slides/cue) which of the church's slides is about to go up ("the offering is
-- starting: the Giving slide"), choosing among the slides the church has put
-- up in earlier services, each described by its words and what was said
-- before it then. Each guess is kept here with the words it heard, and graded
-- against what the operator then did by hand (slide_moments, migration 0096):
--
--   right:  that slide went up within 5 minutes after the guess (or up to a
--           minute before it: the operator was quicker)
--   wrong:  it didn't
--   missed: a slide that had gone up in an earlier service went up by hand
--           with no guess before it
--
-- accuracy = right / (right + wrong + missed). Auto-show waits until it's
-- 98% or better. admin_slide_cues() is the admin site's view of it.
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.slide_cue_guesses (
  id bigint generated always as identity primary key,
  church_id uuid not null references public.churches(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade,
  cue_id uuid references public.slide_cues(id) on delete set null,
  slide_id uuid not null references public.slides(id) on delete cascade,
  guessed_at timestamptz not null default now(),
  -- The words it guessed from, and what it said.
  heard text not null default '' check (char_length(heard) <= 4000),
  sure boolean not null default false,
  why text not null default '' check (char_length(why) <= 300),
  -- The cue's description at the time, and the model that guessed.
  what text not null default '' check (char_length(what) <= 300),
  model text not null default ''
);
create index if not exists slide_cue_guesses_service on public.slide_cue_guesses(service_id, slide_id, guessed_at);
create index if not exists slide_cue_guesses_church on public.slide_cue_guesses(church_id, guessed_at desc);

alter table public.slide_cue_guesses enable row level security;
drop policy if exists "members see guesses" on public.slide_cue_guesses;
drop policy if exists "members add guesses" on public.slide_cue_guesses;
create policy "members see guesses" on public.slide_cue_guesses
  for select using (church_id = public.my_church_id());
create policy "members add guesses" on public.slide_cue_guesses
  for insert with check (church_id = public.my_church_id());
grant select, insert on public.slide_cue_guesses to authenticated;
grant select, insert, update, delete on public.slide_cue_guesses to service_role;

-- Every guess, and every moment it could have guessed, graded. One row each.
create or replace view public.slide_cue_grades
with (security_invoker = true) as
  select 'guess'::text as kind, g.church_id, g.service_id, g.slide_id, g.cue_id, g.guessed_at as at,
         g.heard, g.why, g.sure, g.what,
         case when exists (
           select 1 from public.slide_moments m
           where m.service_id = g.service_id and m.slide_id = g.slide_id
             and m.shown_at between g.guessed_at - interval '1 minute' and g.guessed_at + interval '5 minutes'
         ) then 'right' else 'wrong' end as verdict,
         (select extract(epoch from min(m.shown_at) - g.guessed_at)::int from public.slide_moments m
          where m.service_id = g.service_id and m.slide_id = g.slide_id
            and m.shown_at between g.guessed_at - interval '1 minute' and g.guessed_at + interval '5 minutes') as lead_seconds
  from public.slide_cue_guesses g
  -- Still in its 5 minutes: not graded yet.
  where g.guessed_at < now() - interval '5 minutes'
  union all
  select 'moment', m.church_id, m.service_id, m.slide_id, null::uuid, m.shown_at,
         m.said, '', false, '', 'missed', null
  from public.slide_moments m
  where m.how = 'hand'
    -- It could have been guessed: it had gone up in an earlier service.
    and exists (
      select 1 from public.slide_moments e
      where e.slide_id = m.slide_id and e.service_id is distinct from m.service_id and e.shown_at < m.shown_at
    )
    and not exists (
      select 1 from public.slide_cue_guesses g
      where g.service_id = m.service_id and g.slide_id = m.slide_id
        and g.guessed_at between m.shown_at - interval '5 minutes' and m.shown_at + interval '1 minute'
    );

grant select on public.slide_cue_grades to authenticated;

-- The admin site's page: accuracy overall and per church, and the latest graded rows.
create or replace function public.admin_slide_cues()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare result jsonb;
begin
  perform public.assert_platform_admin();
  with g as (select * from slide_cue_grades)
  select jsonb_build_object(
    'right', (select count(*) from g where verdict = 'right'),
    'wrong', (select count(*) from g where verdict = 'wrong'),
    'missed', (select count(*) from g where verdict = 'missed'),
    'sure_right', (select count(*) from g where verdict = 'right' and sure),
    'sure_wrong', (select count(*) from g where verdict = 'wrong' and sure),
    'lead_seconds', (select round(avg(lead_seconds)) from g where verdict = 'right'),
    'cues', (select count(*) from slide_cues where enabled),
    'churches', coalesce((
      select jsonb_agg(t order by t.total desc) from (
        select c.id, c.name,
               count(*) filter (where verdict = 'right') as "right",
               count(*) filter (where verdict = 'wrong') as "wrong",
               count(*) filter (where verdict = 'missed') as "missed",
               count(*) as total
        from g join churches c on c.id = g.church_id
        group by c.id
      ) t), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(r) from (
        select g.kind, g.verdict, g.at, g.what, g.why, g.sure, g.lead_seconds, right(g.heard, 500) as heard,
               c.name as church, s.title as slide
        from g join churches c on c.id = g.church_id left join slides s on s.id = g.slide_id
        order by g.at desc
        limit 100
      ) r), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.admin_slide_cues() from public, anon;
grant execute on function public.admin_slide_cues() to authenticated;
