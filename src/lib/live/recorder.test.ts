import { describe, expect, it } from "vitest";
import { chunkPath, markScreen, pickFormat } from "./recorder";

describe("pickFormat", () => {
  it("prefers Opus in WebM", () => {
    expect(pickFormat(() => true)?.ext).toBe("webm");
  });
  it("falls back to AAC where only that records (Safari)", () => {
    expect(pickFormat((t) => t === "audio/mp4")).toMatchObject({ mime: "audio/mp4", ext: "m4a" });
  });
  it("is null when nothing records", () => {
    expect(pickFormat(() => false)).toBeNull();
  });
});

describe("markScreen", () => {
  it("marks only changes", () => {
    let m = markScreen([], 0, { kind: "none" });
    m = markScreen(m, 1, { kind: "none" });
    m = markScreen(m, 2.04, { kind: "song", song_id: "a", slide: 0 });
    m = markScreen(m, 3, { kind: "song", song_id: "a", slide: 0 });
    m = markScreen(m, 4, { kind: "song", song_id: "a", slide: 1 });
    expect(m).toEqual([
      { t: 0, kind: "none", song_id: null, slide: null },
      { t: 2, kind: "song", song_id: "a", slide: 0 },
      { t: 4, kind: "song", song_id: "a", slide: 1 },
    ]);
  });
});

describe("chunkPath", () => {
  it("is church, service, then start time", () => {
    expect(chunkPath("c", "s", 1700000000000, "webm")).toBe("c/s/1700000000000.webm");
  });
});
