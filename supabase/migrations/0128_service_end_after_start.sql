-- A service never ends before it started. The end time comes from the
-- console's computer, and a computer whose clock is wrong sent one hours
-- early: The Habitat Church's service of 2026-12-20 06:41 "ended" at
-- 2026-12-19 12:06, and five services in October ended 20 minutes to 1.5
-- hours before they began. History then showed nonsense lengths.
--
-- Such an end becomes the last line heard (or the start, if none), and the
-- time the computer sent is kept in console.sentEnd for the next service
-- check (docs/service-check.md).

create or replace function public.service_end_after_start()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  last_line timestamptz;
begin
  if new.ended_at is not null and new.ended_at < new.started_at then
    select max(created_at) into last_line from public.transcript_segments where service_id = new.id;
    new.console := coalesce(new.console, '{}'::jsonb) || jsonb_build_object('sentEnd', new.ended_at);
    new.ended_at := greatest(new.started_at, coalesce(last_line, new.started_at));
  end if;
  return new;
end;
$$;

drop trigger if exists services_end_after_start on public.services;
create trigger services_end_after_start
  before insert or update of ended_at on public.services
  for each row execute function public.service_end_after_start();

-- The ones already there.
update public.services set ended_at = ended_at where ended_at < started_at;
