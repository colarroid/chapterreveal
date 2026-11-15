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

describe("console reloads for a new version, unnoticed", () => {
  const away = { required: false, listening: false, leaveWarning: false, hiddenMs: 0, idleMs: 31 * MIN };
  it("when nobody has used it for half an hour", () => expect(consoleMayReload(away)).toBe(true));
  it("when it has been out of sight for a minute", () => expect(consoleMayReload({ ...away, idleMs: 0, hiddenMs: MIN })).toBe(true));
  it("sooner for a required update", () => expect(consoleMayReload({ ...away, required: true, idleMs: 11 * MIN })).toBe(true));
  it("not after ten quiet minutes for an ordinary one", () => expect(consoleMayReload({ ...away, idleMs: 11 * MIN })).toBe(false));
  it("never while a service is listening", () => expect(consoleMayReload({ ...away, listening: true, hiddenMs: 10 * MIN })).toBe(false));
  it("never while something asks before leaving (an upload)", () => expect(consoleMayReload({ ...away, leaveWarning: true })).toBe(false));
  it("never while someone is using it", () => expect(consoleMayReload({ ...away, idleMs: MIN })).toBe(false));
});
