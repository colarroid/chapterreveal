-- Announcements up to 5000 characters (from 2000): churches' notices ran
-- longer. The screens' copy of the one scrolling grows with it (5000
-- characters are up to 20000 bytes in UTF-8, plus the look).
alter table public.announcements drop constraint if exists announcements_text_check;
alter table public.announcements add constraint announcements_text_check check (char_length(text) <= 5000);
alter table public.screens drop constraint if exists screens_ticker_size;
alter table public.screens add constraint screens_ticker_size check (ticker is null or octet_length(ticker::text) <= 32000);
