import { describe, expect, it } from "vitest";
import { isFar, shouldJump, shrink, tuneSdp } from "./link-video";
import { cleanStun, NO_ROUTE, pickRoute } from "./video-route";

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

describe("the way to an output on another network", () => {
  // As Cloudflare documents its answer.
  const ANSWER = {
    iceServers: [
      { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
      {
        urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turn:turn.cloudflare.com:3478?transport=tcp", "turns:turn.cloudflare.com:5349?transport=tcp", "turn:turn.cloudflare.com:443?transport=udp", "turn:turn.cloudflare.com:80?transport=tcp", "turns:turn.cloudflare.com:443?transport=tcp"],
        username: "u",
        credential: "c",
      },
    ],
  };

  it("keeps the usual port and the one that's always open, and gives outputs no password", () => {
    const route = pickRoute(ANSWER);
    expect(route.stun).toEqual(["stun:stun.cloudflare.com:3478"]);
    expect(route.servers).toEqual([{ urls: ["stun:stun.cloudflare.com:3478"] }, { urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"], username: "u", credential: "c" }]);
  });

  it("is none when the relay's answer isn't one", () => {
    for (const bad of [null, {}, { iceServers: "x" }, { iceServers: [null] }, { iceServers: [ANSWER.iceServers[0]] }, { iceServers: [{ urls: ANSWER.iceServers[1].urls }] }]) expect(pickRoute(bad)).toEqual(NO_ROUTE);
  });

  it("an output is only ever pointed at an address finder, not a relay", () => {
    expect(cleanStun(["turn:evil.example:3478", "stun:a.example:3478", "stun:b.example"])).toEqual(["stun:a.example:3478"]);
    expect(cleanStun("stun:a.example")).toEqual([]);
  });

  it("knows a direct connection from one over the internet", () => {
    const stats = (local: string, remote: string) => [
      { id: "T", type: "transport", selectedCandidatePairId: "P" },
      { id: "P", type: "candidate-pair", localCandidateId: "L", remoteCandidateId: "R" },
      { id: "L", type: "local-candidate", candidateType: local },
      { id: "R", type: "remote-candidate", candidateType: remote },
    ];
    expect(isFar(stats("host", "host"))).toBe(false);
    expect(isFar(stats("host", "prflx"))).toBe(false);
    expect(isFar(stats("relay", "prflx"))).toBe(true);
    expect(isFar(stats("host", "srflx"))).toBe(true);
    expect(isFar([])).toBeNull();
  });
});
