-- A designed slide up to 1 MB (from 200 KB). An imported PowerPoint's slide
-- of decorative shapes came to 236 KB (The Hope Nation Church, 2026-11-29)
-- and the whole import failed. Its numbers are written shorter now too
-- (lib/slides/pptx-import.ts compactNumbers); this is the room left over.
alter table public.slides drop constraint if exists slides_canvas_size;
alter table public.slides add constraint slides_canvas_size check (canvas is null or octet_length(canvas::text) <= 1000000);
