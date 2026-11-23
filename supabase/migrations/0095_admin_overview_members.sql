-- 0095: the admin dashboard's newest accounts show congregation members'
-- church too (as 0094 does for the Users page): the media team's church
-- first, else the one they joined as a member, and whether they're a member.
--
-- Edits admin_overview() in place (only its recent_users part). Safe to run
-- again: once edited, the text it looks for is gone and nothing changes.

do $$
declare def text := pg_get_functiondef('public.admin_overview'::regproc);
begin
  if position('as member' in def) > 0 then return; end if;
  def := replace(def, 'as confirmed,',
    'as confirmed, (not exists (select 1 from church_members m where m.user_id = u.id) and exists (select 1 from church_followers f where f.user_id = u.id)) as member,');
  def := replace(def, '(select c.name from church_members m', 'coalesce((select c.name from church_members m');
  def := replace(def, 'order by c.created_at limit 1) as church',
    'order by c.created_at limit 1), (select c.name from church_followers f join churches c on c.id = f.church_id where f.user_id = u.id order by f.created_at desc limit 1)) as church');
  execute def;
end $$;
