import { describe, expect, it } from "vitest";
import { consoleMayReload, projectorMayReload } from ".";

const MIN = 60_000;

describe("projector reloads for a new version", () => {
  const quiet = { fullscreen: false, showing: false, lastChange: 0, now: 3 * MIN, quietMs: 2 * MIN };
  it("once the screen has been empty for a while", () => expect(projectorMayReload(quiet)).toBe(true));
  it("never while something is on screen", () => expect(projectorMayReload({ ...quiet, showing: true })).toBe(false));
  it("never right after a change", () => expect(projectorMayReload({ ...quiet, lastChange: 2 * MIN })).toBe(false));
  it("never in fullscreen, which a reload would drop", () => expect(projectorMayReload({ ...quiet, fullscreen: true })).toBe(false));
});

describe("console reloads for a required update", () => {
  const safe = { required: 2, loaded: 1, listening: false, leaveWarning: false, hidden: false, idleMs: 11 * MIN, quietMs: 10 * MIN };
  it("when nobody has used it for a while", () => expect(consoleMayReload(safe)).toBe(true));
  it("when it isn't being looked at", () => expect(consoleMayReload({ ...safe, hidden: true, idleMs: 0 })).toBe(true));
  it("never for an ordinary update", () => expect(consoleMayReload({ ...safe, required: 1 })).toBe(false));
  it("never while a service is listening", () => expect(consoleMayReload({ ...safe, listening: true, hidden: true })).toBe(false));
  it("never while something asks before leaving (an upload)", () => expect(consoleMayReload({ ...safe, leaveWarning: true })).toBe(false));
  it("never while someone is using it", () => expect(consoleMayReload({ ...safe, idleMs: MIN })).toBe(false));
});
