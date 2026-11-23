-- 0099: a picture slide's transition.
--
-- An imported presentation keeps PowerPoint's transitions (lib/slides/
-- pptx.ts): each picture slide says how it comes onto the screen, as a
-- designed page does (canvas.ts). Null: the gentle fade picture slides have
-- always had.
--
-- Applied on 2026-11-23. Safe to run again.

alter table public.slides add column if not exists transition jsonb
  check (transition is null or (
    transition->>'effect' in ('none', 'fade', 'push', 'zoom', 'wipe')
    and transition->>'speed' in ('fast', 'medium', 'slow')
  ));
