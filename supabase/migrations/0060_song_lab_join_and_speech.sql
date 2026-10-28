-- 0060: undoing a split, and Song Lab's label for passages that sound like speech (2026-10-28).
--
-- song_lab_join: the review dashboard's "Join with the passage before"
-- undoes a split (0055), or joins two passages Song Lab split that are one
-- song: this passage's words are added to the passage before it in the same
-- service, and this one is removed. Both must still be to review. Platform
-- admins only.
--
-- speech: for a passage no song names, Song Lab (RASL) asks Claude whether
-- it's singing or speech (a prayer, an exhortation, an announcement):
--   {"kind": "song" | "prayer" | "exhortation" | "announcement" | "other speech",
--    "confidence": "high" | "medium" | "low", "reason": ..., "labelled_at": ...}
-- The dashboard shows it; the reviewer decides.
--
-- Run after 0059. Safe to re-run.

alter table public.song_lab_segments add column if not exists speech jsonb;

create or replace function public.song_lab_join(p_segment uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  seg song_lab_segments%rowtype;
  prev song_lab_segments%rowtype;
begin
  perform public.assert_platform_admin();
  select * into seg from song_lab_segments where id = p_segment for update;
  if not found then
    raise exception 'No such passage.' using errcode = 'P0002';
  end if;
  select * into prev from song_lab_segments
    where service_id = seg.service_id and start_s < seg.start_s
    order by start_s desc limit 1
    for update;
  if not found then
    raise exception 'There''s no passage before this one.' using errcode = 'P0001';
  end if;
  if seg.status <> 'to_review' or prev.status <> 'to_review' then
    raise exception 'Undo the review of both passages first, then join them.' using errcode = 'P0001';
  end if;

  update song_lab_segments set
    words = prev.words || seg.words,
    heard = trim(prev.heard || ' ' || seg.heard),
    end_s = greatest(prev.end_s, seg.end_s),
    final_text = null,
    auto_corrected = case
      when prev.auto_corrected is null then seg.auto_corrected
      when seg.auto_corrected is null then prev.auto_corrected
      else prev.auto_corrected || seg.auto_corrected
    end
  where id = prev.id;
  delete from song_lab_segments where id = seg.id;
  return prev.id;
end;
$$;
revoke all on function public.song_lab_join(uuid) from public, anon;
grant execute on function public.song_lab_join(uuid) to authenticated;
