-- The blog. Platform admins write posts on the admin site; the website shows
-- the published ones to everyone. A post's body is Markdown, with pictures
-- between the paragraphs (uploaded to the blog's own folder), and it may
-- carry a featured image. Drafts are only ever seen by platform admins.

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  -- The address: /blog/<slug>.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 120),
  title text not null check (length(btrim(title)) > 0),
  -- A sentence or two for the list, search engines and the page's description.
  excerpt text not null default '',
  topic text not null default 'Media desk',
  -- A few words for the cover when there's no featured image.
  cover text not null default '',
  image_url text,
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);

create index if not exists blog_posts_published on public.blog_posts (published_at desc) where status = 'published';

alter table public.blog_posts enable row level security;

drop policy if exists "anyone reads published posts" on public.blog_posts;
create policy "anyone reads published posts" on public.blog_posts
  for select using (status = 'published');

drop policy if exists "platform admins manage posts" on public.blog_posts;
create policy "platform admins manage posts" on public.blog_posts
  for all using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Explicit grants (new tables don't get them by default; see 0025). The
-- policies above decide which rows.
grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;
