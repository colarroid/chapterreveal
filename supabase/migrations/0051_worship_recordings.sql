-- 0051: worship recordings for ReedArk Song Lab (2026-10-27).
--
-- Every church has the sound of its worship recorded while Start worship
-- is on (decided 2026-10-27; explained in the Terms of Use, no opt-in): the
-- same desk feed the console listens to, in chunks of about 30 seconds. Each
-- chunk is uploaded to the private "worship-recordings" bucket at
--   <church id>/<service id>/<chunk start, ms since 1970>.<webm|m4a|ogg>
-- and described by a row in worship_chunks (when it starts, how long, and
-- what was on screen while it played). Song Lab, a separate project, reads
-- both with the service role after the service, turns the singing into
-- lyrics, and marks the chunks processed. Nothing here touches the live
-- service: the console records alongside listening and uploads in the
-- background.
--
-- Members can only add chunks, only for their own church and its own
-- services, and only while recording isn't switched off for it. They can't
-- read, change or delete recordings from the browser.
--
-- Run after 0050. Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('worship-recordings', 'worship-recordings', false, 5242880, array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Whether a church records its worship: always, unless settings.record_worship
-- is false (set by platform admins for a church that asks not to be recorded).
create or replace function public.records_worship(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (settings->>'record_worship')::boolean from churches where id = p_church), true);
$$;
revoke all on function public.records_worship(uuid) from public, anon;
grant execute on function public.records_worship(uuid) to authenticated, service_role;

drop policy if exists "members add worship recordings" on storage.objects;
create policy "members add worship recordings" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'worship-recordings'
    and (storage.foldername(name))[1] = public.my_church_id()::text
    and public.records_worship(public.my_church_id())
    and exists (select 1 from public.services s where s.id::text = (storage.foldername(name))[2] and s.church_id = public.my_church_id())
  );

create table if not exists public.worship_chunks (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  -- The file in the worship-recordings bucket. Unique, so a chunk sent twice
  -- after a half-finished request is only described once.
  path text not null unique,
  started_at timestamptz not null,
  duration_ms integer not null check (duration_ms between 0 and 600000),
  bytes integer not null check (bytes >= 0),
  mime text not null,
  -- What was on screen while the chunk played, as it changed:
  -- [{"t": seconds into the chunk, "kind": "song" | "none", "song_id": ..., "slide": ...}]
  on_screen jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  -- Set by Song Lab once it has read the chunk.
  processed_at timestamptz
);
create index if not exists worship_chunks_service on public.worship_chunks (service_id, started_at);
create index if not exists worship_chunks_unprocessed on public.worship_chunks (created_at) where processed_at is null;

alter table public.worship_chunks enable row level security;

drop policy if exists "members add worship chunks" on public.worship_chunks;
create policy "members add worship chunks" on public.worship_chunks
  for insert to authenticated
  with check (
    church_id = public.my_church_id()
    and public.records_worship(church_id)
    and exists (select 1 from public.services s where s.id = worship_chunks.service_id and s.church_id = worship_chunks.church_id)
  );
-- No select, update or delete for members: Song Lab works with the service role.

grant insert on public.worship_chunks to authenticated;
grant select, insert, update, delete on public.worship_chunks to service_role;
