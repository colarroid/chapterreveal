import { describe, expect, it } from "vitest";
import { MAX_PIECE_S, MIN_PIECE_S, Pieces } from "./local-listen";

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

  it("cuts long unbroken speech anyway", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < MAX_PIECE_S * 10; i++) out.push(...p.push(frame(true), 0));
    expect(out).toHaveLength(1);
    expect(out[0].audio.length).toBe(MAX_PIECE_S * SR);
  });

  it("silence isn't sent to the model", () => {
    const p = new Pieces();
    const out = [];
    for (let i = 0; i < MAX_PIECE_S * 10; i++) out.push(...p.push(frame(false), 0));
    expect(out).toHaveLength(0);
    expect(p.pendingBytes).toBe(0);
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
