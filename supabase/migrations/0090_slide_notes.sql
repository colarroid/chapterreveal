-- Speaker notes on any slide (an imported page, a picture, a text or
-- countdown slide): for whoever presents it, shown in the console, never on a
-- screen. A designed slide keeps its notes in its page (slides.canvas.notes);
-- every other kind keeps them here.
--
-- Run after 0089. Safe to run again.

alter table public.slides add column if not exists notes text not null default '';
alter table public.slides drop constraint if exists slides_notes_size;
alter table public.slides add constraint slides_notes_size check (char_length(notes) <= 5000);
