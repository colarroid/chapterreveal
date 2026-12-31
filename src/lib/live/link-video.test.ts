import { describe, expect, it } from "vitest";
import { shouldJump, shrink, tuneSdp } from "./link-video";

const SDP = ["v=0", "m=audio 9 UDP/TLS/RTP/SAVPF 111", "a=rtpmap:111 opus/48000/2", "a=fmtp:111 minptime=10;useinbandfec=1", "m=video 9 UDP/TLS/RTP/SAVPF 96 97", "a=rtpmap:96 VP8/90000", "a=rtpmap:97 rtx/90000", "a=fmtp:97 apt=96", ""].join("\r\n");

describe("a video sent to the output links", () => {
  it("asks for stereo music sound, and a clear picture from the start", () => {
    const lines = tuneSdp(SDP).split("\r\n");
    expect(lines).toContain("a=fmtp:111 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=160000");
    expect(lines[lines.indexOf("a=rtpmap:96 VP8/90000") + 1]).toBe("a=fmtp:96 x-google-start-bitrate=2500");
    // Nothing else is touched.
    expect(lines).toContain("a=fmtp:97 apt=96");
    expect(lines.at(-1)).toBe("");
    expect(lines).toHaveLength(SDP.split("\r\n").length + 1);
  });

  it("never sends it bigger than HD, nor makes a small one bigger", () => {
    expect(shrink(1920, 1080)).toBe(1.5);
    expect(shrink(3840, 2160)).toBe(3);
    expect(shrink(1280, 720)).toBe(1);
    expect(shrink(640, 360)).toBe(1);
    expect(shrink(1080, 1920)).toBeCloseTo(1920 / 720);
  });

  it("only jumps to the projector's place when well off it, and not over and over", () => {
    expect(shouldJump(10, 10.2, 60_000)).toBe(false);
    expect(shouldJump(10, 12, 60_000)).toBe(true);
    expect(shouldJump(12, 10, 60_000)).toBe(true);
    expect(shouldJump(10, 12, 500)).toBe(false);
  });
});
