# Service check (after Sunday and midweek services)

Run when the owner asks to "check the services" or "scan the services".
There is no schedule: it is always asked for. The point: every problem one
church hit is fixed for **all** churches, so no other church meets it.

## Rules

- **Leave out Grace Assembly.** It is the owner's own test church.
- **Fix for all churches**, never one church only. A finding is a pattern to
  remove, not one church's settings to tweak.
- **Read only.** Don't disturb live services. Don't read the HTML of churches'
  slides.
- **Never commit or print** keys, licensed Bible text, transcripts, or files
  churches uploaded.
- **Keep it light.** Use SQL on the database's own tables; no paid AI, no
  heavy tools.
- **Go easy on Supabase's logs.** Reading them counts against the plan's
  log-query allowance (100 GB a month), and a search reads every log line in
  its window, not only the matches. Two service checks that searched whole
  days used about 40 GB in November. So: the tables first (they cost
  nothing); the logs only for what the tables can't say, only for the
  service times (start to end, not the day), only errors (status 400 and
  up), one source at a time, and a few searches, not many.
- **Report in plain words:** what happened, at which church, how often, the
  likely cause, and the fix. Ask before anything destructive or outward.

## What to check

Look at each service since the last check (`services`, by `church_id`, with
`started_at`, `ended_at` and `end_reason`). Services that weren't services
(ended, under 100 words, nothing shown) are deleted an hour after they end
(migration 0117); each leaves a line in `removed_services` with its words,
gaps and console. Look there too: an empty "service" can be a microphone that
wasn't reaching ReedArk.

### 1. Listening
`listening_gaps`, with reason `connection`, `restarted` or `poor_sound`, and
its `detail`.
- Connection drops: how long they lasted and how often. Was the backup on?
  Did the "Cloud captions down" banner show?
- Restarts: was the service ended by silence, or did the operator stop and
  start it? Did it happen during music?
- Poor sound, and the music-with-no-words tip (the singers' mics aren't
  reaching ReedArk).
- Services that ended on their own while people were still there. A
  "chatter" ending carries its reason in `services.end_note` (migration
  0120): the AI's answer, or "only talk heard for 30 minutes"; History's
  "restarted" gap repeats it.

### 2. Scriptures: detection and projection
`verses_shown` (source, confidence, `to_screen_ms`), `auto_decisions`
(outcome, reason, heard) and `transcript_segments`.
- Verses that were said but never shown, and missed references (read the
  transcript around them).
- Wrong verses: shown, then corrected or replaced soon after (outcome
  `corrected` or `wrong`).
- Slow to the screen: a high `to_screen_ms`.
- Wrong translation, or one the preacher asked for that the church doesn't
  have.
- Reading along a range: did it move with the reader?

### 3. Searches that found nothing
`verse_searches` (query, found, picked), added in migration 0112.
- **Every row with `found = 0`** is a search the box couldn't answer: work out
  why (a phrase, a book and chapter with words, spelling, a translation's
  wording) and fix the search.
- Searches where the verse picked wasn't the first one listed: the order needs
  work.
- Also look in the transcript for the pastor asking for a phrase ("where it
  says…", "in John 3, the verse about…") and check it was found.
- Look for the pastor asking the desk for a verse ("media, give it to me",
  "can I have it", "put it up") and check something was shown within a few
  seconds. Compare the wording with the translation that was up: a quote can
  be in another translation's words. (Example: The Hope Nation Church,
  2026-12-06, "close to the brokenhearted", Psalm 34:18. That's the NIV's
  wording, and the console was on NKJV.)

### 4. Sermon points
`sermon_point_events`, `sermon_summaries`, `saved_sermons`.
- Points missed, doubled or wrong compared with the transcript, and points
  shown late.
- "Key point" rows are points made without a number ("I want to make a point,
  and that point is…", `lib/live/unnumbered-point.ts`): were they points, and
  did the operator show them? They only ever wait on a card.
- Summary emails sent (`summary_emails`).

### 5. Songs
`song_detections` (kinds `heard`, `shown`, `unsettled`, `guess`),
`songs_shown`, `song_performances`, `church_songs`.
- Library matches: song heard compared with song shown. Wrong song, or a
  missed song.
- Web search: found, the wrong song, or nothing (`lib/songs/web-search`).
  Lyrics quality.
- The "Next" guess: `guess` compared with the next `shown`, as accuracy per
  church. (Decision `timing`: the card's usual time was up.)
- Follow (the switch on Song Lyrics, off by default). While it's off, the
  move it would have made is a `guess` with decision `follow` (the next slide
  heard) or `follow-early` (the last line of this one heard): compare its
  `slide` with the operator's next `shown` within 20 s. A church where they
  agree about 95% of the time is ready to be told about the switch. While
  it's on, its moves are `shown` with decision `auto` or `early`; one the
  operator changed within 10 s was wrong.
- Singers not heard: songs stepped through by hand (`shown`) with no `heard`
  line of theirs. Did the notice bring the singers' mics in, comparing one
  service with the next?
- Unsettled words: lead mic only, and backup singers not heard.

### 6. Slides and screens
`slides`, `slide_moments`, `slide_cues` and `slide_cue_guesses`, `screens`.
- Import failures (PowerPoint, PDF, Google Slides links), missing pictures or
  fonts, and anything too big.
- Display problems: screens dropping, wrong output, take-down timing.

### 7. What consoles run on
`services.console` (migration 0115): window and screen size, the narrowest
window during the service (`minW`), touch or mouse, device and browser.
- How many services ran in split screen (`split`, or `minW` under 1024),
  and on an iPad or other touch screen. Anything that went wrong there
  (a missed control, a squeezed panel) is a layout fix for all churches.

### 8. Errors and feedback
- `client_errors` (migration 0116): errors in churches' browsers since the
  last check, read first (a table, not logs). Group by message and stack;
  `times` is how often on one page load, `service_id` ties it to a service,
  `build` to the version, `console` to the device and browser.
- Supabase logs (API, auth, Postgres) and the Vercel function errors: errors
  only, within each service's start and end (see "Go easy on Supabase's
  logs" above).
- New `feedback` rows, `church_messages` and `join_requests`.
- New sign-ups, and churches that came back or went quiet.

## After the check

1. List the findings, most serious first, with counts and churches.
2. Fix them with tests (for all churches), check them, then push.
3. Note here any new log needed to see a problem next time.

## Logs added after checks

- `services.console.build` (2026-12-18): the version of ReedArk the console
  ran (commit, short). A console tab left open from before an update runs
  the old version; compare with the commit that deployed the change.
- `services.console.sentEnd` (2026-12-20): the end time a console sent
  when it was before the service's start (a computer with a wrong clock).
  The service's `ended_at` is then its last line heard (migration 0128).
- `auto_decisions.reason` "songs or slides had the screen" (2026-12-26): a
  verse named in full that stayed off because lyrics or a slide were up. The
  console offers it with one click; how often it's followed by the operator
  putting that verse up says whether it should go up by itself.
- A service cut short by a page opening (fixed 2026-12-26, migration 0131):
  `listening_at` more than a few minutes after `ended_at`, and another
  service started moments later.
