-- 0083: the day's scriptures, entered before the service (Scriptures →
-- Today's scriptures), for every computer of the church.
--
-- Most wrong verses in the midweek services of 2026-11-18/19 came from the
-- console guessing among the whole Bible. Knowing the sermon's passages, it
-- tells the transcriber to expect them, treats a reference to them or their
-- words read aloud as clear, and offers each as a button.
--
-- One row per church per day (the day on the operator's computer).
--
-- Paste into the Supabase SQL editor and run once. Safe to run again.

create table if not exists public.scripture_plans (
  church_id uuid not null references public.churches(id) on delete cascade,
  day date not null,
  -- ["Romans 8:28", "Psalm 23", "John 3:16-18"], as written by the operator.
  refs jsonb not null default '[]'::jsonb check (jsonb_typeof(refs) = 'array' and jsonb_array_length(refs) <= 30),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (church_id, day)
);

alter table public.scripture_plans enable row level security;

drop policy if exists "members read scripture plans" on public.scripture_plans;
create policy "members read scripture plans" on public.scripture_plans
  for select using (church_id = public.my_church_id() or public.is_platform_admin());

drop policy if exists "members write scripture plans" on public.scripture_plans;
create policy "members write scripture plans" on public.scripture_plans
  for insert with check (church_id = public.my_church_id());

drop policy if exists "members change scripture plans" on public.scripture_plans;
create policy "members change scripture plans" on public.scripture_plans
  for update using (church_id = public.my_church_id()) with check (church_id = public.my_church_id());

grant select, insert, update on public.scripture_plans to authenticated;
grant all on public.scripture_plans to service_role;
