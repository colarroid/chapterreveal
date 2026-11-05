-- A sermon in parts (2026-11-05): when a service is stopped and started again
-- as a new one, its parts make one summary. service_id is the first part,
-- part_ids the rest, in order. Rewriting a summary replaces its row, so drafts
-- can now be deleted: any untouched one by the media team, any by an approver.
-- Published summaries are never deleted (unpublish first).

alter table public.sermon_summaries
  add column if not exists part_ids uuid[] not null default '{}';
create index if not exists sermon_summaries_parts on public.sermon_summaries using gin (part_ids);

create policy "members delete untouched drafts" on public.sermon_summaries
  for delete using (church_id = public.my_church_id() and status = 'draft' and edited_at is null);

create policy "approvers delete drafts" on public.sermon_summaries
  for delete using (public.can_approve_sermons(church_id) and status = 'draft');

grant delete on public.sermon_summaries to authenticated;
