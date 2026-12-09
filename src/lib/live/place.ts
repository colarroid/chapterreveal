// Where each console was (the verse, song or slide picked), kept in this tab
// so a reload mid-service, or a crash and reload, comes back to it. The
// screen itself already carries on (lib/live/screen.ts keeps what's up) and
// so does listening (use-live-service.ts); this is the operator's own place.
// Only this tab's, for the day: a new tab or tomorrow starts fresh.

export type PlaceConsole = "scriptures" | "songs" | "slides";

/** A place kept longer ago than this is from another service. */
export const PLACE_MAX_AGE_MS = 12 * 60 * 60_000;

const keyOf = (name: PlaceConsole, churchId: string) => `reedark.place.${name}:${churchId}`;

/** The place from its saved form, if it's recent enough. */
export function readPlace<T>(raw: string | null, now = Date.now()): T | null {
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as { at?: unknown; place?: unknown };
    if (typeof kept.at !== "number" || now - kept.at > PLACE_MAX_AGE_MS || kept.place == null) return null;
    return kept.place as T;
  } catch {
    return null;
  }
}

export function keepPlace(name: PlaceConsole, churchId: string, place: unknown): void {
  try {
    if (place == null) sessionStorage.removeItem(keyOf(name, churchId));
    else sessionStorage.setItem(keyOf(name, churchId), JSON.stringify({ at: Date.now(), place }));
  } catch {}
}

export function placeKept<T>(name: PlaceConsole, churchId: string): T | null {
  try {
    return readPlace<T>(sessionStorage.getItem(keyOf(name, churchId)));
  } catch {
    return null;
  }
}
