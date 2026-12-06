-- Words the transcriber heard during singing but never settled into a line
-- (over music it often gives up): kept as kind 'unsettled', so song follow
-- can be measured on what was nearly heard, not only on finished lines.
alter table public.song_detections drop constraint if exists song_detections_kind_check;
alter table public.song_detections add constraint song_detections_kind_check check (kind in ('heard', 'shown', 'unsettled'));
