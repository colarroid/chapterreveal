-- Templates a church saved (Slides -> Templates -> Saved): ReedArk's
-- templates bookmarked to find again, for the whole media team, as slides
-- are. A template deleted (or a church) takes its bookmarks with it.
create table if not exists public.saved_templates (
  church_id uuid not null references public.churches (id) on delete cascade,
  template_id uuid not null references public.slide_templates (id) on delete cascade,
  saved_by uuid references auth.users (id) on delete set null,
  saved_at timestamptz not null default now(),
  primary key (church_id, template_id)
);
create index if not exists saved_templates_template on public.saved_templates (template_id);
alter table public.saved_templates enable row level security;

create policy "members see saved templates" on public.saved_templates
  for select using (church_id = public.my_church_id());
create policy "members save templates" on public.saved_templates
  for insert with check (church_id = public.my_church_id());
create policy "members unsave templates" on public.saved_templates
  for delete using (church_id = public.my_church_id());
