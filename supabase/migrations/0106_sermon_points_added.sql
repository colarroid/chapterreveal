-- A sermon point added by hand in the scripture console is kept with the
-- service like any other (sermon_point_events kind 'added').
alter table public.sermon_point_events drop constraint if exists sermon_point_events_kind_check;
alter table public.sermon_point_events add constraint sermon_point_events_kind_check check (kind in ('heard', 'titled', 'shown', 'edited', 'added', 'dismissed', 'taken_back'));
