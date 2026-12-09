import { describe, expect, it } from "vitest";
import { ErrorQueue, isNoise, keyOf, MAX_KINDS } from "./error-report";

describe("isNoise", () => {
  it("leaves out what isn't ours or can't be acted on", () => {
    expect(isNoise("ResizeObserver loop completed with undelivered notifications.", null)).toBe(true);
    expect(isNoise("Script error.", null)).toBe(true);
    expect(isNoise("TypeError: Failed to fetch", null)).toBe(true);
    expect(isNoise("AbortError: signal is aborted without reason", null)).toBe(true);
    expect(isNoise("TypeError: x is undefined", "at f (chrome-extension://abc/content.js:1:2)")).toBe(true);
    expect(isNoise("", null)).toBe(true);
  });
  it("keeps real errors", () => {
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'verse')", "at show (https://app.reedark.com/_next/a.js:1:2)")).toBe(false);
  });
});

describe("ErrorQueue", () => {
  const boom = () => {
    const e = new TypeError("boom");
    e.stack = "TypeError: boom\n    at show (https://app.reedark.com/_next/a.js:1:2)";
    return e;
  };

  it("counts the same error once", () => {
    const q = new ErrorQueue();
    q.add("error", boom(), "/scriptures", null);
    q.add("error", boom(), "/scriptures", null);
    const sent = q.take();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "error", message: "TypeError: boom", times: 2, page: "/scriptures" });
    expect(q.size).toBe(0);
  });

  it("keeps at most MAX_KINDS different errors per page load, counting repeats of those", () => {
    const q = new ErrorQueue();
    const err = (i: number) => new Error(`e${i}`);
    for (let i = 0; i < MAX_KINDS + 5; i++) q.add("error", err(i), "/", null);
    expect(q.take()).toHaveLength(MAX_KINDS);
    expect(q.add("error", err(0), "/", null)).toBe(true);
    expect(q.add("error", err(MAX_KINDS + 1), "/", null)).toBe(false);
  });

  it("puts a failed send back, merging counts", () => {
    const q = new ErrorQueue();
    q.add("rejection", "lost", "/songs", "svc", new Date("2026-12-09T10:00:00Z"));
    const sent = q.take();
    q.add("rejection", "lost", "/songs", "svc", new Date("2026-12-09T10:05:00Z"));
    q.putBack(sent);
    const again = q.take();
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ times: 2, first_at: "2026-12-09T10:00:00.000Z", service_id: "svc" });
  });

  it("tells errors from different places apart", () => {
    expect(keyOf("error", "m", "m\n at a (x.js:1:1)")).not.toBe(keyOf("error", "m", "m\n at b (y.js:2:2)"));
  });
});
