// Countdown and clock slides: what they count to, and how they read.
//
// A countdown slide is kept as its settings (slides.body holds them as
// JSON): to a time of day ("service starts at 9:00") or for a number of
// minutes from when it goes up. The moment it goes to the screen the
// console works out the exact time it counts down to, so the output page,
// whatever its clock, only ever counts to a fixed instant.

export type TimerKind = "countdown" | "clock";

export interface TimerSettings {
  /** "at": a time of day today; "in": minutes from when it goes up. */
  mode: "at" | "in";
  /** "09:00", for "at". */
  time: string;
  /** For "in". */
  minutes: number;
  /** Above the numbers: "Service starts in". */
  message: string;
  /** Countdown only: shown once it reaches zero ("Welcome!"); empty keeps 0:00. */
  after: string;
}

export const DEFAULT_TIMER: TimerSettings = { mode: "at", time: "09:00", minutes: 10, message: "Service starts in", after: "Welcome!" };
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** The settings from a saved slide's body; anything odd falls back to the default. */
export function parseTimer(body: string | null | undefined): TimerSettings {
  let raw: Partial<Record<keyof TimerSettings, unknown>> = {};
  try {
    const v = JSON.parse(body || "{}");
    if (v && typeof v === "object") raw = v as typeof raw;
  } catch {}
  const minutes = Number(raw.minutes);
  return {
    mode: raw.mode === "in" ? "in" : "at",
    time: typeof raw.time === "string" && TIME.test(raw.time) ? raw.time : DEFAULT_TIMER.time,
    minutes: Number.isFinite(minutes) && minutes >= 1 && minutes <= 600 ? Math.round(minutes) : DEFAULT_TIMER.minutes,
    message: typeof raw.message === "string" ? raw.message.slice(0, 120) : DEFAULT_TIMER.message,
    after: typeof raw.after === "string" ? raw.after.slice(0, 120) : DEFAULT_TIMER.after,
  };
}

export const serializeTimer = (t: TimerSettings): string => JSON.stringify({ mode: t.mode, time: t.time, minutes: t.minutes, message: t.message, after: t.after });

/**
 * When the countdown reaches zero, in milliseconds since the epoch, as of
 * `now` (local time for "at": today at that time, or tomorrow once today's
 * is more than an hour past, so a slide made on Saturday for 9:00 counts to
 * Sunday 9:00 when it goes up).
 */
export function timerUntil(t: TimerSettings, now: number = Date.now()): number {
  if (t.mode === "in") return now + t.minutes * 60_000;
  const m = TIME.exec(t.time);
  const d = new Date(now);
  d.setHours(m ? Number(m[1]) : 9, m ? Number(m[2]) : 0, 0, 0);
  if (d.getTime() < now - 60 * 60_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** "9:41", "0:07", "1:02:03": the time left, never below zero. */
export function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** "9:41 am", the time now. */
export function formatClock(now: number = Date.now()): string {
  return new Date(now).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
}
