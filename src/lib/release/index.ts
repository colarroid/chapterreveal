// Keeping open windows on the latest version, silently, without ever
// cutting into a service or showing churches anything about it.
//
// /api/version is a static file written at build time (no server code runs
// when it's read), with the build and REQUIRED_UPDATE below. Open windows
// read it every few minutes while they're open:
//
// - Projector windows reload themselves after any deploy, once the screen
//   has been empty for a couple of minutes and they're not fullscreen (a
//   reload drops fullscreen, and only a click on the projector gets it
//   back). A fullscreen projector gets the new version the next time the
//   console's Present opens it.
// - Consoles reload themselves when nobody would notice: no service
//   listening, nothing that asks before leaving (an upload), and the tab out
//   of sight for a minute or untouched for half an hour. A deploy that
//   raises REQUIRED_UPDATE shortens that to ten minutes untouched.
//
// No message is ever shown about any of this.
//
// Raise REQUIRED_UPDATE by one in a commit that fixes something every open
// console must have soon (15 November 2026: the sign-in refresh loop).

export const REQUIRED_UPDATE = 1;

/** The build this tab loaded. "dev" locally, where nothing is checked. */
export const LOADED_BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

export interface Version {
  build: string;
  required: number;
}

export const CHECK_EVERY_MS = 5 * 60_000;

/**
 * Calls `onNewer` when the deployed version differs from this tab's: every
 * few minutes, and when the tab is looked at again. Returns a stop function.
 */
export function watchForUpdate(onNewer: (v: Version) => void): () => void {
  if (LOADED_BUILD === "dev") return () => {};
  let stopped = false;
  const check = async () => {
    if (stopped || !navigator.onLine) return;
    try {
      const res = await fetch("/api/version", { cache: "no-store" });
      const v = (await res.json()) as Partial<Version>;
      if (!stopped && v.build && v.build !== "dev" && v.build !== LOADED_BUILD) onNewer({ build: v.build, required: Number(v.required) || 0 });
    } catch {
      // Offline or a blip: next time.
    }
  };
  const onShow = () => {
    if (document.visibilityState === "visible") void check();
  };
  void check();
  const timer = setInterval(check, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", onShow);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onShow);
  };
}

/** Whether a projector may reload now: not fullscreen, and nothing on screen for `quietMs`. */
export function projectorMayReload(s: { fullscreen: boolean; showing: boolean; lastChange: number; now: number; quietMs: number }): boolean {
  return !s.fullscreen && !s.showing && s.now - s.lastChange >= s.quietMs;
}

/** Out of sight this long, a console may reload for any new version. */
export const HIDDEN_MS = 60_000;
/** Untouched this long, a console may reload for any new version. */
export const QUIET_MS = 30 * 60_000;
/** …or for a required one. */
export const QUIET_REQUIRED_MS = 10 * 60_000;

/** Whether a console may reload itself now for the version deployed. */
export function consoleMayReload(s: { required: boolean; listening: boolean; leaveWarning: boolean; hiddenMs: number; idleMs: number }): boolean {
  if (s.listening || s.leaveWarning) return false;
  return s.hiddenMs >= HIDDEN_MS || s.idleMs >= (s.required ? QUIET_REQUIRED_MS : QUIET_MS);
}
