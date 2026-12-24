import { describe, expect, it } from "vitest";
import { HeardWindow, SAID_WINDOW_MS } from "./cues";

describe("HeardWindow", () => {
  it("keeps the last words only", () => {
    const w = new HeardWindow();
    w.add("s1", "we thank God for his word this morning", 0);
    w.add("s1", "now ushers please come forward", SAID_WINDOW_MS + 1000);
    expect(w.since(SAID_WINDOW_MS * 2, SAID_WINDOW_MS + 1000)).toBe("now ushers please come forward");
  });

  it("starts again for a new service", () => {
    const w = new HeardWindow();
    w.add("s1", "old words from the first service", 0);
    w.add("s2", "new", 10);
    expect(w.since(SAID_WINDOW_MS, 10)).toBe("new");
    expect(w.service).toBe("s2");
  });
});
