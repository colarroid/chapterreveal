-- 0102: whole Bibles and the song library are written down when they're
-- downloaded (lib/library/server: who, which, when), so a day's allowance can
-- be held to and scraping seen. Only the server reads and writes it (RLS on,
-- no policies: the service key). And the console's song list gets each song's
-- first line and whether the church edited it from here, not from the
-- lyrics themselves (locked by 0103).
--
-- Safe to run before the app that uses it, and again.

create table if not exists public.library_downloads (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  church_id uuid references public.churches(id) on delete cascade,
  kind text not null check (kind in ('bible', 'songs', 'song', 'key')),
  item text not null default '',
  at timestamptz not null default now()
);
create index if not exists library_downloads_user_kind_at on public.library_downloads (user_id, kind, at desc);
alter table public.library_downloads enable row level security;
revoke all on public.library_downloads from anon, authenticated;

-- The church's song list: titles and first lines, never the words.
create or replace function public.church_song_list(p_church uuid)
returns table (song_id uuid, title text, author text, first_line text, edited boolean)
language sql
stable
security definer
set search_path = public
as $$
  select cs.song_id,
    coalesce(cs.title, s.title),
    coalesce(cs.author, s.author),
    coalesce(
      nullif(trim(split_part(coalesce((select string_agg(x->>'text', E'\n') from jsonb_array_elements(cs.slides) x), ''), E'\n', 1)), ''),
      s.first_line
    ),
    (cs.slides is not null or cs.title is not null)
  from church_songs cs
  join songs s on s.id = cs.song_id
  where cs.church_id = p_church
    and (p_church = public.my_church_id() or public.is_platform_admin())
  order by cs.song_id;
$$;
revoke all on function public.church_song_list(uuid) from public, anon;
grant execute on function public.church_song_list(uuid) to authenticated;
