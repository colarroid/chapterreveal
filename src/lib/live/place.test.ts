import { describe, expect, it } from "vitest";
import { PLACE_MAX_AGE_MS, readPlace } from "./place";

describe("readPlace", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  it("gives back a recent place", () => {
    expect(readPlace(JSON.stringify({ at: now - 60_000, place: { id: "s1", slide: 3 } }), now)).toEqual({ id: "s1", slide: 3 });
  });
  it("forgets a place from another service", () => {
    expect(readPlace(JSON.stringify({ at: now - PLACE_MAX_AGE_MS - 1, place: { id: "s1" } }), now)).toBeNull();
  });
  it("ignores nothing kept or a broken record", () => {
    expect(readPlace(null, now)).toBeNull();
    expect(readPlace("{not json", now)).toBeNull();
    expect(readPlace(JSON.stringify({ place: { id: "s1" } }), now)).toBeNull();
  });
});
