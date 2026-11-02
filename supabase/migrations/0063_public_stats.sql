-- Two totals for the home page's Get started strip (2026-11-02): verses put
-- on screen automatically, and churches that have run a service. Visitors
-- aren't signed in, so this runs as its owner and returns the two numbers
-- only: nothing about any one church.

create or replace function public.public_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'verses_auto', (select count(*) from public.verses_shown where source = 'detected'),
    'churches', (select count(distinct church_id) from public.services)
  );
$$;

revoke all on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated, service_role;
