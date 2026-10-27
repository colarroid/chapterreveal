-- 0052: ReedArk Song Lab results, for the review dashboard (2026-10-27).
--
-- Song Lab (the separate RASL project, on Modal) turns each service's
-- worship recording (0051) into segments: a song it recognised, or a
-- passage it couldn't name. It writes them here with the service role, and
-- uploads the stitched audio to the private "song-lab" bucket at
--   <service id>/part-<n>.ogg
-- The review dashboard (also in RASL, its own Vercel project) shows them to
-- platform admins, who confirm, change, add as a new song, or reject each
-- one. Every decision is kept: it's the labelled data accuracy scoring and
-- training need.
--
-- Platform admins only. Church members see nothing here.
--
-- Run after 0051. Safe to re-run.

create table if not exists public.song_lab_services (
  service_id uuid primary key references public.services(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  processed_at timestamptz not null default now(),
  -- The stitched audio: [{"n": 1, "path": "<service>/part-1.ogg", "started_at": ..., "offset_s": 0, "length_s": 41.9}]
  parts jsonb not null default '[]'::jsonb,
  -- How many songs Song Lab compared the singing with.
  library_songs integer
);

create table if not exists public.song_lab_segments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.song_lab_services(service_id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  -- Which part's audio it's in, and where: seconds from the service's first recording.
  part integer not null,
  start_s real not null,
  end_s real not null,
  -- Song Lab's suggestion, and how it got it: the lyrics matched a library
  -- song ('library'), or only its slide was on screen ('screen').
  song_id uuid references public.songs(id) on delete set null,
  named_by text check (named_by in ('library', 'screen')),
  match real not null default 0,
  screen_song_id uuid references public.songs(id) on delete set null,
  -- What it heard, from which transcription ('en', 'multi').
  model text not null default '',
  heard text not null default '',
  words jsonb not null default '[]'::jsonb,
  -- The review.
  status text not null default 'to_review' check (status in ('to_review', 'confirmed', 'changed', 'new_song', 'rejected')),
  final_song_id uuid references public.songs(id) on delete set null,
  -- What was really sung, as the admin corrected it (null: as heard).
  final_text text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists song_lab_segments_service on public.song_lab_segments (service_id, start_s);
create index if not exists song_lab_segments_to_review on public.song_lab_segments (created_at) where status = 'to_review';

alter table public.song_lab_services enable row level security;
alter table public.song_lab_segments enable row level security;

drop policy if exists "admins read song lab services" on public.song_lab_services;
create policy "admins read song lab services" on public.song_lab_services for select using (public.is_platform_admin());
drop policy if exists "admins read song lab segments" on public.song_lab_segments;
create policy "admins read song lab segments" on public.song_lab_segments for select using (public.is_platform_admin());
drop policy if exists "admins review song lab segments" on public.song_lab_segments;
create policy "admins review song lab segments" on public.song_lab_segments for update using (public.is_platform_admin()) with check (public.is_platform_admin());
-- Song Lab writes everything else with the service role.

grant select on public.song_lab_services to authenticated;
grant select, update on public.song_lab_segments to authenticated;
grant select, insert, update, delete on public.song_lab_services, public.song_lab_segments to service_role;

-- The dashboard's list: every processed service, newest first, with its
-- church and how many segments are left to review.
create or replace function public.song_lab_overview()
returns table (service_id uuid, church_id uuid, church_name text, started_at timestamptz, processed_at timestamptz, segments integer, to_review integer, songs integer)
language sql
stable
security definer
set search_path = public
as $$
  select l.service_id, l.church_id, c.name, s.started_at, l.processed_at,
    count(g.id)::int,
    count(g.id) filter (where g.status = 'to_review')::int,
    count(g.id) filter (where coalesce(g.final_song_id, g.song_id) is not null and g.status <> 'rejected')::int
  from song_lab_services l
  join churches c on c.id = l.church_id
  join services s on s.id = l.service_id
  left join song_lab_segments g on g.service_id = l.service_id
  where public.is_platform_admin()
  group by l.service_id, c.name, s.started_at
  order by s.started_at desc;
$$;
revoke all on function public.song_lab_overview() from public, anon;
grant execute on function public.song_lab_overview() to authenticated;

-- The stitched audio. Song Lab uploads with the service role; admins play it
-- through short-lived links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('song-lab', 'song-lab', false, 52428800, array['audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins play song lab audio" on storage.objects;
create policy "admins play song lab audio" on storage.objects
  for select to authenticated
  using (bucket_id = 'song-lab' and public.is_platform_admin());
