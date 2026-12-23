// A console opened again (a refresh, a crash) with its service still open:
// it carries on by itself while the service is clearly going, and asks first
// once it has gone quiet. A test left open for a quarter of an hour started
// listening again on a refresh, and looked as if a sound had started it
// (2026-12-23).

/** Nothing heard or shown for this long: ask before listening again. */
export const ASK_AFTER_MS = 5 * 60_000;

/** When the service last had words heard or a verse shown (its start, if neither yet). */
export function lastSignOfLife(startedAt: string, ...signs: (string | null | undefined)[]): number {
  return Math.max(...[startedAt, ...signs].filter((s): s is string => !!s).map((s) => new Date(s).getTime()));
}

export const askBeforePickingUp = (lastSign: number, now: number) => now - lastSign >= ASK_AFTER_MS;
