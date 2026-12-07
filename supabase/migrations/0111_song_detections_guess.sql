-- "Next" on the song cards (lib/songs/dwell.ts): each guess kept as kind
-- 'guess' (decision 'timing'), with the card it points at, so how often and
-- how early it was right can be measured against the operator's moves
-- ('shown'): part of deciding when lyrics can move by themselves again.
alter table public.song_detections drop constraint if exists song_detections_kind_check;
alter table public.song_detections add constraint song_detections_kind_check check (kind in ('heard', 'shown', 'unsettled', 'guess'));
