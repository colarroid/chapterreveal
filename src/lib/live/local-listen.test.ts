import { describe, expect, it } from "vitest";
import { BASE_FOR_V2, LocalListener, LONG_PIECE_S, MAX_PIECE_S, MIN_PIECE_S, Pieces, quickEnoughForV2, V2_MIN } from "./local-listen";

const SR = 16000;
/** 100 ms of 16-bit audio: speech (a tone) or near silence. */
const frame = (loud: boolean) => {
  const a = new Int16Array(SR / 10);
  for (let i = 0; i < a.length; i++) a[i] = loud ? Math.round(8000 * Math.sin(i / 3)) : (i % 2 ? 20 : -20);
  return a.buffer;
};

describe("Pieces", () => {
  it("cuts at the first pause after a couple of seconds of speech", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < 25; i++) out.push(...p.push(frame(true), i * 100)); // 2.5 s speech
    expect(out).toHaveLength(0);
    for (let i = 0; i < 6; i++) out.push(...p.push(frame(false), 2500 + i * 100));
    expect(out).toHaveLength(1);
    expect(out[0].audio.length / SR).toBeGreaterThanOrEqual(MIN_PIECE_S);
    expect(out[0].to).toBeGreaterThan(2500);
    // Cut after 0.4 s of quiet; the quiet after it starts the next piece.
    expect(p.pendingBytes).toBe(2 * (SR / 10) * 2);
  });

  it("a short pause early in a line doesn't cut it", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < 5; i++) out.push(...p.push(frame(true), 0));
    for (let i = 0; i < 6; i++) out.push(...p.push(frame(false), 0));
    expect(out).toHaveLength(0);
    expect(p.pendingBytes).toBe(11 * (SR / 10) * 2);
  });

  it("cuts long unbroken speech anyway, by MAX_PIECE_S", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < MAX_PIECE_S * 10; i++) out.push(...p.push(frame(true), 0));
    expect(out).toHaveLength(1);
    expect(out[0].audio.length).toBeGreaterThanOrEqual((LONG_PIECE_S - 0.2) * SR);
    expect(out[0].audio.length).toBeLessThanOrEqual(MAX_PIECE_S * SR);
  });

  it("with no pause, a long line is cut at its quietest moment, not mid-word", () => {
    const p = new Pieces();
    const out = [];
    // 5 s of speech, a gap of 200 ms (between two words), then speech on past LONG_PIECE_S.
    for (let i = 0; i < 50; i++) out.push(...p.push(frame(true), i * 100));
    out.push(...p.push(frame(false), 5000), ...p.push(frame(false), 5100));
    for (let i = 0; i < 50; i++) out.push(...p.push(frame(true), 5200 + i * 100));
    expect(out).toHaveLength(1);
    expect(out[0].audio.length).toBe(52 * (SR / 10));
    // What came after the gap starts the next piece.
    expect(p.pendingBytes).toBe(50 * (SR / 10) * 2);
  });

  it("silence isn't sent to the model", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < MAX_PIECE_S * 10; i++) out.push(...p.push(frame(false), 0));
    expect(out).toHaveLength(0);
    expect(p.pendingBytes).toBeLessThan(MAX_PIECE_S * SR * 2);
  });

  it("when the connection is back, what's gathered is a piece now, less the moment being spoken", () => {
    const p = new Pieces();
    for (let i = 0; i < 30; i++) p.push(frame(true), 1000 + i * 100); // 3 s, no pause yet
    const piece = p.finish(SR); // the last second goes to the connection
    expect(piece!.audio.length).toBe(2 * SR);
    expect(piece!.from).toBe(1000);
    expect(piece!.to).toBe(3000);
    expect(p.pendingBytes).toBe(0);
    expect(new Pieces().finish(SR)).toBeNull();
  });
});

describe("LocalListener.speed: how fast this computer's model kept up, for the gap's record", () => {
  it("says nothing with too little heard, and starts over after saying", () => {
    const l = new LocalListener();
    expect(l.speed()).toBeNull();
    const priv = l as unknown as { heardS: number; busyMs: number };
    priv.heardS = 240;
    priv.busyMs = 40_000;
    expect(l.speed()).toBe("6.0x real time over 240 s");
    expect(l.speed()).toBeNull();
  });
});

describe("which offline model a computer listens with (Moonshine base or v2)", () => {
  it("v2 only for a computer whose Moonshine base heard the clip quickly enough, and v2 itself quick enough there", () => {
    expect(quickEnoughForV2(null)).toBe(false);
    expect(quickEnoughForV2({ base: BASE_FOR_V2 - 0.5, at: 0 })).toBe(false);
    expect(quickEnoughForV2({ base: 5.5, at: 0 })).toBe(true);
    expect(quickEnoughForV2({ base: 5.5, v2: 3.0, at: 0 })).toBe(true);
    expect(quickEnoughForV2({ base: 5.5, v2: V2_MIN - 0.4, at: 0 })).toBe(false);
  });
});
