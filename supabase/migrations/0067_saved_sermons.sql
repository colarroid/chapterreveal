-- Sermons a church member saved to read again (2026-11-06). Private to them: the
-- church can't see what anyone saved. Which sermons they can read is still decided
-- by member_sermons (migration 0066), so one from a church they've left, or that
-- was unpublished, simply stops showing.

create table public.saved_sermons (
  user_id uuid not null references auth.users(id) on delete cascade,
  summary_id uuid not null references public.sermon_summaries(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, summary_id)
);

alter table public.saved_sermons enable row level security;

create policy "people see what they saved" on public.saved_sermons
  for select using (user_id = auth.uid());
create policy "people save sermons" on public.saved_sermons
  for insert with check (user_id = auth.uid());
create policy "people unsave sermons" on public.saved_sermons
  for delete using (user_id = auth.uid());

grant select, insert, delete on public.saved_sermons to authenticated;
grant select, insert, update, delete on public.saved_sermons to service_role;
