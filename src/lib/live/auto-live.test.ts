import { describe, expect, it } from "vitest";
import type { Detection } from "@/lib/scripture/parser";
import { AutoLive } from "./auto-live";

const det = (kind: Detection["kind"], book: number, chapter: number, verseStart?: number, confidence = 0.95, more: Partial<Detection> = {}): Detection => ({
  ref: { book, chapter, verseStart },
  start: 0,
  end: 1,
  confidence,
  kind,
  ...more,
});
const on = (more: Partial<{ serviceId: string | null; free: boolean; now: number }> = {}) => ({ serviceId: "s1", free: true, now: 1000, ...more });
const JOHN = det("explicit", 42, 3, 16, 0.85);

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("Live turned on by the first verse named", () => {
  it("is turned on by a verse named outright", () => {
    expect(new AutoLive().wakes(JOHN, on())).toBe(true);
  });

  it("isn't by a quote, a guess, a chapter alone or an offline number", () => {
    const a = new AutoLive();
    expect(a.wakes(det("quote", 42, 3, 16), on())).toBe(false);
    expect(a.wakes(det("paraphrase", 42, 3, 16), on())).toBe(false);
    expect(a.wakes(det("explicit", 42, 3, 16, 0.75), on())).toBe(false);
    expect(a.wakes(det("explicit", 42, 3, undefined, 1), on())).toBe(false);
    expect(a.wakes({ ...JOHN, offline: true }, on())).toBe(false);
  });

  it("is by the verses of a chapter just named", () => {
    // "Exodus chapter twelve." "We are reading thirty six to thirty eight." (City of Christ, 2026-12-31)
    const a = new AutoLive();
    const v36 = det("followup", 1, 12, 36, 0.9);
    expect(a.wakes(v36, on())).toBe(false);
    a.heard([det("explicit", 1, 12, undefined, 0.55)], 1000);
    expect(a.wakes(v36, on({ now: 20_000 }))).toBe(true);
    expect(a.wakes(det("followup", 42, 3, 16, 0.9), on({ now: 20_000 }))).toBe(false);
    expect(a.wakes(v36, on({ now: 20 * 60_000 }))).toBe(false);
  });

  it("never takes the screen from something else, nor acts with no service", () => {
    expect(new AutoLive().wakes(JOHN, on({ free: false }))).toBe(false);
    expect(new AutoLive().wakes(JOHN, on({ serviceId: null }))).toBe(false);
  });

  it("stays off for the service once the operator turns Live off, until they turn it on", () => {
    const a = new AutoLive();
    a.switched(false, "s1");
    expect(a.wakes(JOHN, on())).toBe(false);
    expect(a.wakes(JOHN, on({ serviceId: "s2" }))).toBe(true);
    a.switched(true, "s1");
    expect(a.wakes(JOHN, on())).toBe(true);
  });

  it("remembers that through a reload", () => {
    const m = store();
    new AutoLive(() => m).switched(false, "s1");
    expect(new AutoLive(() => m).wakes(JOHN, on())).toBe(false);
    expect(new AutoLive(() => m).wakes(JOHN, on({ serviceId: "s2" }))).toBe(true);
  });

  it("isn't held back by Live turned off before the service", () => {
    const a = new AutoLive();
    a.switched(false, null);
    expect(a.wakes(JOHN, on())).toBe(true);
  });
});
