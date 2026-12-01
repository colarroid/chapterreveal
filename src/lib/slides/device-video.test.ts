import { describe, expect, it } from "vitest";
import { fingerprint } from "./device-video";

describe("a video's fingerprint", () => {
  it("the same file, the same; another file (even the same size), another", async () => {
    const a = new Blob([new Uint8Array(3_000_000).fill(1)], { type: "video/mp4" });
    const same = new Blob([new Uint8Array(3_000_000).fill(1)], { type: "video/mp4" });
    const end = new Uint8Array(3_000_000).fill(1);
    end[end.length - 1] = 2;
    const other = new Blob([end], { type: "video/mp4" });
    expect(await fingerprint(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(await fingerprint(same)).toBe(await fingerprint(a));
    expect(await fingerprint(other)).not.toBe(await fingerprint(a));
  });
});
