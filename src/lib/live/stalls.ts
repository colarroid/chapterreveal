// How smoothly the console runs during a service, counted in the browser:
// each time the page froze (a long task: busy, not drawing or answering
// clicks) for 100 ms or more. Saved with the service (services.ui_stalls,
// migration 0084) and listed in the service report when a church's laptop
// struggles, so we hear before they do. Counts only.

export interface Stalls {
  over100: number;
  over250: number;
  over1000: number;
  worst_ms: number;
  /** Time spent frozen in all. */
  busy_ms: number;
  /** Minutes watched. */
  minutes: number;
}

/** A freeze shorter than this isn't counted: a frame or two, not felt. */
const MIN_MS = 100;
/** Without long-task timing (Safari, Firefox): a timer this often, and how late it fires. */
const TICK_MS = 250;

export function watchStalls(): { read: () => Stalls; stop: () => void } {
  const s: Stalls = { over100: 0, over250: 0, over1000: 0, worst_ms: 0, busy_ms: 0, minutes: 0 };
  const since = performance.now();
  const note = (ms: number) => {
    if (ms < MIN_MS) return;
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
      for (const e of list.getEntries()) note(e.duration);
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
    read: () => ({ ...s, minutes: Math.round((performance.now() - since) / 60_000) }),
    stop,
  };
}
