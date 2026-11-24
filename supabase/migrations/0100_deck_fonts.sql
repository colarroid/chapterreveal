-- 0100: fonts that imported presentations bring with them.
--
-- A PowerPoint made in Google Slides or Canva often carries its fonts inside
-- it. An editable import (lib/slides/pptx-import.ts) keeps them here, one
-- folder per church, named by their contents (the same font is kept once),
-- and every screen loads them from here (canvas.ts DeckFont, isOwnFont).
-- Public to read (a projector loads them without signing in); a church's
-- media team adds only to its own folder.
--
-- Applied on 2026-11-24. Safe to run again.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deck-fonts', 'deck-fonts', true, 5242880, array['font/ttf', 'font/otf', 'font/woff', 'font/woff2', 'application/octet-stream'])
on conflict (id) do nothing;

drop policy if exists "members add deck fonts" on storage.objects;
create policy "members add deck fonts" on storage.objects for insert to authenticated
  with check (bucket_id = 'deck-fonts' and (storage.foldername(name))[1] = public.my_church_id()::text);
drop policy if exists "members see deck fonts" on storage.objects;
create policy "members see deck fonts" on storage.objects for select to authenticated
  using (bucket_id = 'deck-fonts' and (storage.foldername(name))[1] = public.my_church_id()::text);
