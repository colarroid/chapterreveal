-- 0049: receipts from the output screens, so the console can show how fast
-- each screen (projector, vMix, OBS) is following, and warn when one is only
-- catching up from the saved copy or has stopped answering.
--
-- Output pages aren't signed in, so they can't send on the church's screen
-- channel (0019). They post receipts on a channel of their own,
-- "screen-ack:<token>": any output with a real address may send there, and
-- only the church's signed-in members may read it. The worst a stranger who
-- knows an address could do is send a false receipt; they still can't put
-- anything on the screen.
-- Run after 0048. Safe to re-run. No new tables, so no grants beyond the function's.

create or replace function public.is_screen_receipt_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_topic like 'screen-ack:%' and exists (select 1 from screens where token = substring(p_topic from 12));
$$;
revoke all on function public.is_screen_receipt_topic(text) from public;
grant execute on function public.is_screen_receipt_topic(text) to anon, authenticated;

drop policy if exists "screens send receipts" on realtime.messages;
create policy "screens send receipts" on realtime.messages
  for insert to anon, authenticated
  with check (realtime.messages.extension = 'broadcast' and public.is_screen_receipt_topic(realtime.topic()));

drop policy if exists "members read their screen receipts" on realtime.messages;
create policy "members read their screen receipts" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() = 'screen-ack:' || (select token from public.screens where church_id = public.my_church_id())
  );
