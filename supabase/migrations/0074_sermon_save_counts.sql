-- How many people saved each sermon, for the members' app (home, Saved and
-- the sermon page show it; nothing when none have). saved_sermons only lets
-- people see their own saves (migration 0067), so the counts come from here:
-- only for published sermons of churches the person has joined, and only the
-- number, never who.

create or replace function public.member_sermon_saves()
returns table (summary_id uuid, saves integer)
language sql
stable
security definer
set search_path = public
as $$
  select s.summary_id, count(*)::int as saves
  from saved_sermons s
  join sermon_summaries m on m.id = s.summary_id and m.status = 'published'
  join church_followers f on f.church_id = m.church_id and f.user_id = auth.uid()
  group by s.summary_id
$$;

revoke all on function public.member_sermon_saves() from public, anon;
grant execute on function public.member_sermon_saves() to authenticated;
