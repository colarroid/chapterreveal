import { describe, expect, it } from "vitest";
import { makeRoom } from "./copy-keeper";
import { COPY_BYTES_PER_S, fileKey, nextTurn, outOfStep } from "./copy-sender";

describe("videos sent ahead", () => {
  it("clears the oldest copy that isn't wanted, and only as many as needed", () => {
    const kept = [
      { video: "a", size: 40 },
      { video: "b", size: 40 },
      { video: "c", size: 10 },
    ];
    expect(makeRoom(kept, [], 10, 100)).toEqual([]);
    expect(makeRoom(kept, [], 30, 100)).toEqual(["a"]);
    expect(makeRoom(kept, ["a"], 30, 100)).toEqual(["b"]);
  });

  it("says when one can't fit without losing a video that's wanted", () => {
    expect(makeRoom([{ video: "a", size: 80 }], ["a"], 30, 100)).toBeNull();
    expect(makeRoom([], [], 101, 100)).toBeNull();
  });

  it("keeps the pace for all outputs together, and doesn't save up idle time", () => {
    expect(nextTurn(0, 1000, COPY_BYTES_PER_S)).toBe(2000);
    expect(nextTurn(2000, 1000, COPY_BYTES_PER_S)).toBe(3000);
  });

  it("tells a changed file from the one before", () => {
    const f = { size: 10, lastModified: 1, name: "a.mp4" };
    expect(fileKey(f)).toBe(fileKey({ ...f }));
    expect(fileKey(f)).not.toBe(fileKey({ ...f, lastModified: 2 }));
  });

  it("knows an output that's somewhere else in the video", () => {
    const at = (time: number, x = {}) => ({ id: "a", time, duration: 30, paused: false, ended: false, ...x });
    expect(outOfStep(at(10), at(10.6))).toBe(false);
    expect(outOfStep(at(25), at(5))).toBe(true);
    expect(outOfStep(at(30, { ended: true, paused: true }), at(5))).toBe(true);
    expect(outOfStep(at(30, { ended: true, paused: true }), at(29.8, { ended: true }))).toBe(false);
    expect(outOfStep(at(10, { paused: true }), at(10))).toBe(true);
  });
});
