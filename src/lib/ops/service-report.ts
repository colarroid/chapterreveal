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

/** Auto put it up (not the operator, nor a card clicked). */
const byAuto = (v: VerseRow) => v.source === "detected" && v.to_screen_ms !== null;

export function scoreServices(
  services: ServiceRow[],
  verses: VerseRow[],
  decisions: DecisionRow[],
  points: PointRow[],
  lastLineAt: Record<string, string | undefined>,
  now: number,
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

    issues.sort((a, b) => a.minute - b.minute);
    out.push({ id: s.id, church: s.church, started_at: s.started_at, minutes: Math.round((s.audio_seconds ?? 0) / 60), auto: autos.length, operator: vs.filter((v) => !byAuto(v)).length, speedMs, issues });
  }
  return out.sort((a, b) => b.issues.length - a.issues.length);
}
