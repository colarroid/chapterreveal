-- "Help ReedArk improve": a short survey in the consoles (a few questions,
-- a couple of minutes), asked in rounds. Each answer is one row: who gave
-- it, for which church, in which round, the answers and the 0-10 score.
-- A member adds their own and reads their own (to know they've answered
-- this round); the team reads them all from the admin site (service role).
--
-- Run after 0090. Safe to run again.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  round text not null check (char_length(round) <= 40),
  answers jsonb not null default '{}'::jsonb check (octet_length(answers::text) <= 8000),
  score smallint check (score between 0 and 10),
  created_at timestamptz not null default now(),
  unique (user_id, round)
);
create index if not exists feedback_round on public.feedback(round, created_at desc);

alter table public.feedback enable row level security;
drop policy if exists "members add their feedback" on public.feedback;
drop policy if exists "members see their feedback" on public.feedback;
create policy "members add their feedback" on public.feedback
  for insert with check (user_id = auth.uid() and church_id = public.my_church_id());
create policy "members see their feedback" on public.feedback
  for select using (user_id = auth.uid());
