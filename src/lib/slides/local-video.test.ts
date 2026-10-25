import { describe, expect, it } from "vitest";
import { DEFAULT_LOCAL_VIDEO, formatDuration, parseLocalVideo, sameFile, serializeLocalVideo } from "./local-video";

describe("videos from the computer", () => {
  it("reads back what it saved", () => {
    const s = { file: "Easter promo.mp4", size: 52_000_000, duration: 187.4, muted: true, end: "next" as const };
    expect(parseLocalVideo(serializeLocalVideo(s))).toEqual(s);
  });

  it("falls back to safe settings for anything odd", () => {
    expect(parseLocalVideo("not json")).toEqual(DEFAULT_LOCAL_VIDEO);
    expect(parseLocalVideo(JSON.stringify({ file: 3, size: -1, muted: "yes", end: "explode" }))).toEqual(DEFAULT_LOCAL_VIDEO);
  });

  it("formats a length", () => {
    expect(formatDuration(7)).toBe("0:07");
    expect(formatDuration(187.9)).toBe("3:07");
    expect(formatDuration(3735)).toBe("1:02:15");
  });

  it("knows the file by its name and size", () => {
    const s = { ...DEFAULT_LOCAL_VIDEO, file: "a.mp4", size: 10 };
    expect(sameFile(s, { name: "a.mp4", size: 10 })).toBe(true);
    expect(sameFile(s, { name: "a.mp4", size: 11 })).toBe(false);
    expect(sameFile(s, { name: "b.mp4", size: 10 })).toBe(false);
  });
});
