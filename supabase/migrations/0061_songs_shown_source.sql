-- How each song went up in a service, for History and service reviews:
-- followed from the singing ('auto'), a suggestion card the operator chose
-- ('suggestion'), or picked by hand ('operator'). Older rows stay null.
alter table public.songs_shown add column if not exists source text
  check (source in ('auto', 'suggestion', 'operator'));
