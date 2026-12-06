// How smoothly the console runs during a service, counted in the browser:
// each time the page froze (a long task: busy, not drawing or answering
// clicks) for 100 ms or more. Saved with the service (services.ui_stalls,
// migration 0084) and listed in the service report when a church's laptop
// struggles, so we hear before they do. Counts, and the worst few with what
// was going on: when in the service, which console was open, whether the tab
// was hidden, and the heavy work running then (doing()). Freezes of 3 to 5
// seconds at City of Christ and Habitat (2026-12) left only their length.

export interface Stalls {
  over100: number;
  over250: number;
  over1000: number;
  worst_ms: number;
  /** Time spent frozen in all. */
  busy_ms: number;
  /** Minutes watched. */
  minutes: number;
  /** The worst freezes, longest first: minutes into the service, how long, the console's page, hidden, and the work running. */
  worst?: { at_min: number; ms: number; page: string; hidden: boolean; doing: string[] }[];
}

/** How many of the worst freezes are kept. */
const WORST_KEPT = 5;
/** Work that ended this soon before a freeze may have caused it. */
const DOING_AFTER_MS = 1500;
const running = new Map<number, { label: string; from: number; to?: number }>();
let nextJob = 1;

/**
 * Marks heavy work in this page (a Bible or the song library opened, a
 * verse index built, a presentation imported) for the freeze record: call
 * the returned function when it's done.
 */
export function doing(label: string): () => void {
  const id = nextJob++;
  running.set(id, { label, from: performance.now() });
  return () => {
    const j = running.get(id);
    if (j) j.to = performance.now();
    // Kept a moment, for a freeze noticed just after.
    setTimeout(() => running.delete(id), DOING_AFTER_MS * 2);
  };
}

/** The work running between `from` and `to` (performance.now() times). */
function workAt(from: number, to: number): string[] {
  const out = new Set<string>();
  for (const j of running.values()) if (j.from <= to && (j.to === undefined || j.to >= from - DOING_AFTER_MS)) out.add(j.label);
  return [...out];
}

/** A freeze shorter than this isn't counted: a frame or two, not felt. */
const MIN_MS = 100;
/** Without long-task timing (Safari, Firefox): a timer this often, and how late it fires. */
const TICK_MS = 250;

export function watchStalls(): { read: () => Stalls; stop: () => void } {
  const s: Stalls = { over100: 0, over250: 0, over1000: 0, worst_ms: 0, busy_ms: 0, minutes: 0 };
  const since = performance.now();
  const note = (ms: number, startedAt = performance.now() - ms) => {
    if (ms < MIN_MS) return;
    if (ms >= 250) {
      const worst = (s.worst ??= []);
      worst.push({
        at_min: Math.round(((startedAt - since) / 60_000) * 10) / 10,
        ms: Math.round(ms),
        page: typeof location === "undefined" ? "" : location.pathname,
        hidden: typeof document !== "undefined" && document.hidden,
        doing: workAt(startedAt, startedAt + ms),
      });
      worst.sort((a, b) => b.ms - a.ms);
      worst.length = Math.min(worst.length, WORST_KEPT);
    }
    s.over100++;
    if (ms >= 250) s.over250++;
    if (ms >= 1000) s.over1000++;
    s.worst_ms = Math.max(s.worst_ms, Math.round(ms));
    s.busy_ms += Math.round(ms);
  };
  let stop = () => {};
  const longTasks = typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask");
  if (longTasks) {
    const o = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) note(e.duration, e.startTime);
    });
    o.observe({ type: "longtask" });
    stop = () => o.disconnect();
  } else {
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      // A hidden tab's timers are slowed on purpose: not a freeze.
      if (typeof document === "undefined" || !document.hidden) note(now - last - TICK_MS);
      last = now;
    }, TICK_MS);
    stop = () => clearInterval(t);
  }
  return {
    read: () => ({ ...s, ...(s.worst && { worst: s.worst.map((w) => ({ ...w })) }), minutes: Math.round((performance.now() - since) / 60_000) }),
    stop,
  };
}
