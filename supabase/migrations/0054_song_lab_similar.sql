-- 0054: before Song Lab's dashboard adds a new song, library songs it may
-- already be (2026-10-27).
--
-- The review dashboard's "New song" checks this first and offers the match
-- instead, so a song sung under a different title isn't added twice to the
-- shared library. Same word clean-up and trigram matching as the library's
-- own duplicate check (flag_duplicates, 0037), but measured as how much of
-- the new lyrics the library song already contains: a passage is often only
-- part of a song (a chorus, sung over and over).
--
-- Platform admins only. Run after 0053. Safe to re-run.

create or replace function public.song_lab_similar(p_title text, p_body text)
returns table (id uuid, title text, author text, first_line text, score real)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  w text := song_words(p_body);
  t text := song_words(p_title);
begin
  perform public.assert_platform_admin();
  return query
    select s.id, s.title, s.author, s.first_line,
      greatest(word_similarity(w, song_words(s.body)), case when t <> '' and song_words(s.title) = t then 1 else 0 end)::real as score
    from songs s
    where s.church_id is null
      and ((t <> '' and song_words(s.title) = t) or (length(w) >= 20 and word_similarity(w, song_words(s.body)) >= 0.5))
    order by score desc
    limit 3;
end;
$$;
revoke all on function public.song_lab_similar(text, text) from public, anon;
grant execute on function public.song_lab_similar(text, text) to authenticated;
