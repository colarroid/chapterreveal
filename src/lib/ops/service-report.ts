import { KJV_SHAPE } from "@/lib/scripture/kjv-shape";
import { detectWithCarry, unfinishedTail, type ParseContext } from "@/lib/scripture/parser";

// The daily service report (api/cron/service-report): each service of the
// last day, scored for what churches would notice going wrong, so we hear
// about it before they tell us. Read from what the consoles keep with the
// service: verses shown, Auto's decisions (auto_decisions, migration 0081),
// sermon points, and the transcript's timing.

export interface ServiceRow {
  id: string;
  church: string;
  started_at: string;
  ended_at: string | null;
  audio_seconds: number | null;
  /** How smoothly the console ran (lib/live/stalls.ts, migration 0084). */
  ui_stalls?: { over100?: number; over250?: number; over1000?: number; worst_ms?: number; busy_ms?: number } | null;
}
export interface VerseRow {
  service_id: string;
  label: string;
  shown_at: string;
  source: string;
  to_screen_ms: number | null;
}
export interface DecisionRow {
  service_id: string;
  at: string;
  ref: string;
  outcome: string;
  reason: string | null;
  heard: string | null;
}
export interface PointRow {
  service_id: string;
  at: string;
  kind: string;
  label: string;
  title: string | null;
  sure: boolean | null;
  why: string | null;
}

/** A stretch the console wasn't hearing (listening_gaps, migration 0062). */
export interface GapRow {
  service_id: string;
  started_at: string;
  ended_at: string;
  reason: string;
  /** Why, when the console could tell (migration 0087): offline, the session refused, the socket. */
  detail?: string | null;
}
/** A line of a service's transcript. */
export interface LineRow {
  service_id: string;
  seq: number;
  text: string;
  created_at: string;
}

export interface Issue {
  /** Minutes into the service. */
  minute: number;
  what: string;
}

export interface ServiceScore {
  id: string;
  church: string;
  started_at: string;
  minutes: number;
  /** Verses Auto put up, and verses the operator put up. */
  auto: number;
  operator: number;
  /** Auto's typical time from the words spoken to the verse sent (the median), when it put any up. */
  speedMs: number | null;
  issues: Issue[];
}

/** Two of Auto's verses this close together, the first a different one: it flashed up wrong. */
const FLASH_MS = 5000;
/** Auto took longer than this from the words spoken to the screen: slow, listed. */
export const SLOW_MS = 1500;
/** A service shorter than this (in audio) is a test, not reported. */
const MIN_AUDIO_S = 10 * 60;
/** Still listening this long after its last line: left open. */
const LEFT_OPEN_MS = 2 * 60 * 60_000;

/** Freezes of the console a person would feel (a quarter second or more): this many in a service is listed. */
const STALLS_LISTED = 10;
/** Not hearing for this long (a gap, or nothing transcribed while listening): listed. */
const NOT_HEARING_MS = 60_000;
/** This long with no line transcribed while the service was listening: listed. */
const QUIET_MS = 5 * 60_000;
/** What the preacher said this long before the operator searched for a verse, quoted beside it. */
const BEFORE_SEARCH_MS = 45_000;
const mmss = (ms: number) => `${Math.round(ms / 60_000)} min`;
const clip = (t: string, n = 140) => (t.length > n ? `…${t.slice(-n)}` : t);
const GAP_WHY: Record<string, string> = { connection: "the connection dropped", poor_sound: "the sound was low or unclear", restarted: "the service was stopped and started again" };
// A number in words or digits, or an ordinal ("twenty seventh"): a line naming a chapter or verse by number.
const NUMBER_WORD = /\b(?:\d+(?:st|nd|rd|th)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/i;

/**
 * What went wrong with listening, and what to look at in what was heard:
 * - stretches the console wasn't hearing (connection, sound, a restart), or
 *   heard nothing while listening (the first 55 minutes at Habitat, 2026-11-22);
 * - every verse the operator searched for by hand, with what was said just
 *   before, for a reference the reader missed (Psalm "one one nine",
 *   Hope Nation, 2026-11-22);
 * - a line naming a chapter or verse by number that was read as no reference
 *   ("John, the third chapter, the twenty seventh verse", Sons of God is Zion).
 */
export function listeningIssues(s: ServiceRow, gaps: GapRow[], lines: LineRow[], verses: VerseRow[]): Issue[] {
  const start = new Date(s.started_at).getTime();
  const minute = (t: number) => Math.max(0, Math.round((t - start) / 6000) / 10);
  const clock = (t: number) => new Date(t).toISOString().slice(11, 16);
  const issues: Issue[] = [];
  for (const g of gaps.filter((x) => x.service_id === s.id)) {
    const from = new Date(g.started_at).getTime();
    const to = new Date(g.ended_at).getTime();
    if (to - from >= NOT_HEARING_MS)
      issues.push({ minute: minute(from), what: `Not hearing from ${clock(from)} to ${clock(to)} UTC (${mmss(to - from)}): ${GAP_WHY[g.reason] ?? g.reason}${g.detail ? ` (${g.detail})` : ""}` });
  }
  const mine = lines.filter((l) => l.service_id === s.id).sort((a, b) => a.seq - b.seq);
  const end = s.ended_at ? new Date(s.ended_at).getTime() : mine.length ? new Date(mine[mine.length - 1].created_at).getTime() : start;
  // Nothing transcribed for a long stretch while listening (from the start, between lines, to the end).
  const times = [start, ...mine.map((l) => new Date(l.created_at).getTime()), end];
  for (let i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] >= QUIET_MS) issues.push({ minute: minute(times[i - 1]), what: `Nothing transcribed from ${clock(times[i - 1])} to ${clock(times[i])} UTC (${mmss(times[i] - times[i - 1])})` });
  }
  // Verses the operator had to search for, with what was said just before.
  for (const v of verses.filter((x) => x.service_id === s.id && x.source === "search")) {
    const at = new Date(v.shown_at).getTime();
    const said = mine.filter((l) => {
      const t = new Date(l.created_at).getTime();
      return t <= at + 2000 && t >= at - BEFORE_SEARCH_MS;
    });
    issues.push({ minute: minute(at), what: `Operator searched for ${v.label}${said.length ? `. Just before: "${clip(said.map((l) => l.text).join(" "))}"` : ", with nothing transcribed just before"}` });
  }
  // A chapter or verse named by number that was read as no reference.
  let ctx: ParseContext = {};
  let carry: string | null = null;
  for (const l of mine) {
    const res = detectWithCarry(l.text, KJV_SHAPE, ctx, carry);
    ctx = res.context;
    carry = unfinishedTail(carry ? `${carry} ${l.text}` : l.text);
    // (Not a line that names a book and stops at "chapter": its number comes in the next line.)
    const carriesOn = res.context.pendingBook !== undefined || /\b(?:chapter|verses?)[\s.,!?]*$/i.test(l.text);
    if (!res.detections.length && !res.missing.length && !carriesOn && /\b(?:chapter|verses?)\b/i.test(l.text) && NUMBER_WORD.test(l.text.replace(/\b(?:chapter|verses?)\b/gi, "")))
      issues.push({ minute: minute(new Date(l.created_at).getTime()), what: `Heard, but read as no verse: "${clip(l.text)}"` });
  }
  return issues;
}

/** Auto put it up (not the operator, nor a card clicked). */
const byAuto = (v: VerseRow) => v.source === "detected" && v.to_screen_ms !== null;

export function scoreServices(
  services: ServiceRow[],
  verses: VerseRow[],
  decisions: DecisionRow[],
  points: PointRow[],
  lastLineAt: Record<string, string | undefined>,
  now: number,
  /** Listening gaps and transcripts, for listeningIssues. */
  heard?: { gaps: GapRow[]; lines: LineRow[] },
): ServiceScore[] {
  const out: ServiceScore[] = [];
  for (const s of services) {
    if ((s.audio_seconds ?? 0) < MIN_AUDIO_S) continue;
    const start = new Date(s.started_at).getTime();
    const minute = (at: string) => Math.max(0, Math.round((new Date(at).getTime() - start) / 6000) / 10);
    const vs = verses.filter((v) => v.service_id === s.id).sort((a, b) => a.shown_at.localeCompare(b.shown_at));
    const ds = decisions.filter((d) => d.service_id === s.id);
    const ps = points.filter((p) => p.service_id === s.id);
    const issues: Issue[] = [];

    for (const d of ds) {
      if (d.outcome === "corrected") issues.push({ minute: minute(d.at), what: d.reason === "cleared" ? `Auto put up ${d.ref}; the operator cleared it` : `Auto put up ${d.ref}; the operator replaced it with ${d.reason}` });
      if (d.outcome === "wrong") issues.push({ minute: minute(d.at), what: `Operator pressed Wrong verse on ${d.ref}` });
      if (d.outcome === "preview") issues.push({ minute: minute(d.at), what: `${d.ref} heard while Live was off: in the preview only` });
    }
    const autoOff = ds.filter((d) => d.outcome === "auto_off");
    if (autoOff.length) issues.push({ minute: minute(autoOff[0].at), what: `${autoOff.length} reference${autoOff.length > 1 ? "s" : ""} heard with Auto off (first: ${autoOff[0].ref})` });

    // Auto's verse replaced by Auto within seconds, by a different one: flashed up wrong.
    const autos = vs.filter(byAuto);
    for (let i = 1; i < autos.length; i++) {
      const a = autos[i - 1];
      const b = autos[i];
      // (Widened as the preacher reads on, 3:16 then 3:16-17, isn't a flash.)
      if (new Date(b.shown_at).getTime() - new Date(a.shown_at).getTime() < FLASH_MS && a.label !== b.label && !b.label.startsWith(`${a.label}-`))
        issues.push({ minute: minute(a.shown_at), what: `${a.label} flashed up, then ${b.label}` });
    }

    // Speed: speech to screen, for Auto's verses (to_screen_ms).
    const times = autos.map((v) => v.to_screen_ms!).sort((a, b) => a - b);
    const speedMs = times.length ? times[Math.floor(times.length / 2)] : null;
    for (const v of autos) if (v.to_screen_ms! > SLOW_MS) issues.push({ minute: minute(v.shown_at), what: `${v.label} took ${(v.to_screen_ms! / 1000).toFixed(1)} s from the words to the screen` });

    for (const p of ps) {
      if (p.kind === "titled" && !p.title && p.why && p.why !== "AI said it isn't a point") issues.push({ minute: minute(p.at), what: `${p.label}: no title (${p.why})` });
    }

    // The media laptop struggling: freezes long enough to feel, or any over a second.
    const st = s.ui_stalls;
    if (st && ((st.over250 ?? 0) >= STALLS_LISTED || (st.over1000 ?? 0) > 0))
      issues.push({ minute: 0, what: `The console froze ${st.over250 ?? 0} times for a quarter second or more (${st.over1000 ?? 0} over a second, the longest ${((st.worst_ms ?? 0) / 1000).toFixed(1)} s): a slow laptop or too much open on it` });

    const last = lastLineAt[s.id];
    if (!s.ended_at && last && now - new Date(last).getTime() > LEFT_OPEN_MS) issues.push({ minute: minute(last), what: "Left listening: the service was never ended" });

    if (heard) issues.push(...listeningIssues(s, heard.gaps, heard.lines, vs));
    issues.sort((a, b) => a.minute - b.minute);
    out.push({ id: s.id, church: s.church, started_at: s.started_at, minutes: Math.round((s.audio_seconds ?? 0) / 60), auto: autos.length, operator: vs.filter((v) => !byAuto(v)).length, speedMs, issues });
  }
  return out.sort((a, b) => b.issues.length - a.issues.length);
}
