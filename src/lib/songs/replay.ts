// Checking song detection against a real service: the lines heard in a
// worship service (from its detection log) are played through today's
// engine, with Follow on and nobody touching anything, and compared with
// what the media team actually had on screen. Run it on old services after
// a change to see whether detection got better or worse.

import { FollowEngine } from "./engine";
import type { SongIndex } from "./matcher";

/** A row of the song_detections log (migration 0027). */
export interface LoggedEvent {
  at: string;
  kind: "heard" | "shown";
  heard: string | null;
  decision: string | null;
  song_id: string | null;
  slide: number | null;
}

export interface ReplayReport {
  /** Finished lines of singing in the log. */
  lines: number;
  /** Lines sung while the team had a song up (what can be checked). */
  checked: number;
  /** Lines sung while the team had up a song no longer in the library (deleted since): not checked. */
  gone: number;
  /** Of those, lines where the replay had the same song on screen. */
  sameSong: number;
  /** …and the same slide. */
  sameSlide: number;
  /** Songs the replay put up on its own. */
  autoShows: number;
  /** …of which the wrong song (not what the team had up). */
  wrongShows: number;
  /** Lines where it offered songs to pick, and how often the right one was among them. */
  offered: number;
  offeredRight: number;
  /** Per song the team put up: seconds of singing before the replay had it up (null: never). */
  found: { song_id: string; seconds: number | null }[];
}

/** An automatic slide replaced by the team within this long was a mistake, not the truth. */
const CORRECTED_MS = 10_000;
/** The team often puts a song up a few seconds after the singing starts. */
const TEAM_LAG_MS = 6000;

/**
 * What the team had on screen over time: every slide shown, except
 * automatic ones the operator replaced within a few seconds, and songs the
 * operator marked wrong (from then, nothing: id "").
 */
function truth(events: LoggedEvent[]): { at: number; id: string; slide: number }[] {
  const shown = events.filter((e) => e.kind === "shown" && e.song_id).map((e) => ({ ...e, t: Date.parse(e.at) }));
  return shown
    .filter((e, i) => {
      if (e.decision !== "auto" && e.decision !== "early") return true;
      const later = shown.slice(i + 1);
      // Marked wrong before another song of its own went up: a mistake.
      const wrong = later.find((n) => n.song_id === e.song_id && (n.decision === "rejected" || n.decision === "operator" || n.decision === "suggestion"));
      if (wrong?.decision === "rejected") return false;
      const fix = later.find((n) => n.t - e.t <= CORRECTED_MS && (n.decision === "operator" || n.decision === "suggestion"));
      return !fix || fix.song_id === e.song_id;
    })
    .map((e) => ({ at: e.t, id: e.decision === "rejected" ? "" : e.song_id!, slide: e.slide ?? 0 }));
}

/**
 * `orders`: a song's slides in the order this church sings it (Arrange),
 * where it set one; otherwise as written. The console tells the engine the
 * slide that comes next, so it can go up ahead of the singer: the replay
 * does the same (it didn't, and following within a song looked worse than
 * it was).
 */
export function replay(library: SongIndex, events: LoggedEvent[], usage?: Map<string, number>, own?: SongIndex | null, orders?: Map<string, number[]>): ReplayReport {
  const songById = new Map(library.songs.map((s) => [s.id, s]));
  const nextOf = (id: string, slide: number): number | undefined => {
    const order = orders?.get(id) ?? Array.from({ length: songById.get(id)?.slides.length ?? 0 }, (_, i) => i);
    const at = order.indexOf(slide);
    return at >= 0 ? order[at + 1] : undefined;
  };
  const engine = new FollowEngine();
  engine.library = library;
  // The church's own songs, listened for first as the console does.
  engine.own = own ?? null;
  if (usage) engine.usage = usage;
  const team = truth(events);
  // The team's song for a line sung at \`t\`: what they had up then, or put
  // up shortly after (they're often a line or two behind the singer).
  const teamAt = (t: number) => {
    let now: (typeof team)[number] | null = null;
    for (const e of team) if (e.at <= t) now = e;
    const soon = team.find((e) => e.at > t && e.at - t <= TEAM_LAG_MS && e.id);
    const pick = soon && soon.id !== now?.id ? soon : now;
    return pick?.id ? pick : null;
  };

  const report: ReplayReport = { lines: 0, checked: 0, gone: 0, sameSong: 0, sameSlide: 0, autoShows: 0, wrongShows: 0, offered: 0, offeredRight: 0, found: [] };
  let current: { id: string; slide: number } | null = null;
  const firstHeard = new Map<string, number>();
  const foundAt = new Map<string, number>();

  for (const e of events) {
    if (e.kind !== "heard" || !e.heard) continue;
    const t = Date.parse(e.at);
    report.lines++;
    const want = teamAt(t);
    const o = engine.hear({ recent: e.heard, final: true, current: current && { ...current, next: nextOf(current.id, current.slide) }, follow: true, now: t });
    if (o.show) {
      if (o.show.how === "auto") {
        report.autoShows++;
        // (Against a song deleted since, it can't be told.)
        if (want && songById.has(want.id) && want.id !== o.show.id) report.wrongShows++;
      }
      engine.shown(o.show.id, current, t);
      current = { id: o.show.id, slide: o.show.slide };
    }
    if (o.suggestions.length && want) {
      report.offered++;
      if (o.suggestions.some((s) => s.id === want.id)) report.offeredRight++;
    }
    if (!want) continue;
    if (!songById.has(want.id)) {
      report.gone++;
      continue;
    }
    report.checked++;
    if (!firstHeard.has(want.id)) firstHeard.set(want.id, t);
    if (current?.id === want.id) {
      report.sameSong++;
      if (!foundAt.has(want.id)) foundAt.set(want.id, t);
      if (current.slide === want.slide) report.sameSlide++;
    }
  }
  report.found = [...firstHeard].map(([id, t]) => ({ song_id: id, seconds: foundAt.has(id) ? Math.round((foundAt.get(id)! - t) / 1000) : null }));
  return report;
}

export interface AlongsideReport {
  /** Slides the operator put up by hand (or from a suggestion). */
  teamMoves: number;
  /** …that the engine already had on screen: the click wasn't needed. */
  already: number;
  /** Slides the engine put up itself (a new song, or the next slide). */
  engineMoves: number;
  /** …that the operator replaced within a few seconds with something else: it fought them. */
  undone: number;
}

/** The operator's own picks (not the engine's, which the replay makes afresh). */
const BY_HAND = new Set(["operator", "suggestion"]);

/**
 * The service as it really ran: the operator's own clicks are played in
 * too (the engine is told, as the console tells it), and the engine,
 * with Follow on, moves between them. How often the engine was already
 * on the slide the operator then clicked to (a click it saved them), and
 * how often it moved somewhere the operator straight away undid.
 */
export function replayAlongside(library: SongIndex, events: LoggedEvent[], usage?: Map<string, number>, own?: SongIndex | null, orders?: Map<string, number[]>): AlongsideReport {
  const songById = new Map(library.songs.map((s) => [s.id, s]));
  const nextOf = (id: string, slide: number): number | undefined => {
    const order = orders?.get(id) ?? Array.from({ length: songById.get(id)?.slides.length ?? 0 }, (_, i) => i);
    const at = order.indexOf(slide);
    return at >= 0 ? order[at + 1] : undefined;
  };
  const engine = new FollowEngine();
  engine.library = library;
  engine.own = own ?? null;
  if (usage) engine.usage = usage;
  const r: AlongsideReport = { teamMoves: 0, already: 0, engineMoves: 0, undone: 0 };
  // (Typed this way so the loop's changes aren't narrowed away.)
  let current = null as { id: string; slide: number } | null;
  let lastEngine = null as { id: string; slide: number; at: number } | null;
  for (const e of events) {
    const t = Date.parse(e.at);
    if (e.kind === "shown") {
      // The engine's own moves at the time aren't the truth: today's engine decides afresh.
      if (!e.song_id || !BY_HAND.has(e.decision ?? "") || !songById.has(e.song_id)) continue;
      const slide = e.slide ?? 0;
      r.teamMoves++;
      if (current?.id === e.song_id && current.slide === slide) r.already++;
      else if (lastEngine && t - lastEngine.at <= CORRECTED_MS) r.undone++;
      lastEngine = null;
      // As the console tells it: a slide picked by hand is held a while; one picked from the suggestions isn't.
      engine.shown(e.song_id, current, t, e.decision === "operator", slide);
      current = { id: e.song_id, slide };
      continue;
    }
    if (!e.heard) continue;
    const o = engine.hear({ recent: e.heard, final: true, current: current && { ...current, next: nextOf(current.id, current.slide) }, follow: true, now: t });
    if (o.show) {
      r.engineMoves++;
      engine.shown(o.show.id, current, t);
      current = { id: o.show.id, slide: o.show.slide };
      lastEngine = { ...current, at: t };
    }
  }
  return r;
}
