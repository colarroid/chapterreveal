import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BACKLOG_MAX_BYTES, INLINE_TAIL_S, OPEN_TIMEOUT_MS, SILENT_SOCKET_MS, STALLED_MS, Transcriber } from "./transcriber";

// A socket under the test's control: it opens, closes and receives when told.
class FakeSocket {
  static instances: FakeSocket[] = [];
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  binaryType = "";
  sent: (ArrayBuffer | string)[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: ArrayBuffer | string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({ code: 1006, reason: "" });
  }
  /** The audio it was sent, in bytes. */
  get audioBytes() {
    return this.sent.filter((d): d is ArrayBuffer => typeof d !== "string").reduce((n, b) => n + b.byteLength, 0);
  }
}

/** Audio with sound in it (silence isn't sent: lib/live/quiet-gate.ts). */
const chunk = (bytes: number) => {
  const s = new Int16Array(bytes / 2);
  s.fill(3000);
  return s.buffer;
};
const silence = (bytes: number) => new ArrayBuffer(bytes);
const events = () => ({ onPartial: vi.fn(), onFinal: vi.fn(), onStatus: vi.fn() });

describe("transcriber audio backlog", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ url: "wss://x", protocols: [], sampleRate: 16000 }) })));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("holds audio until the socket opens, then sends it first", async () => {
    const t = new Transcriber(events());
    await t.start();
    const ws = FakeSocket.instances[0];
    t.send(chunk(100));
    t.send(chunk(200));
    expect(ws.audioBytes).toBe(0);
    expect(t.backlogSeconds).toBeCloseTo(300 / 32000);
    ws.open();
    expect(ws.audioBytes).toBe(300);
    expect(t.backlogSeconds).toBe(0);
    t.send(chunk(50));
    expect(ws.audioBytes).toBe(350);
    expect(t.audioSeconds).toBeCloseTo(350 / 32000);
  });

  it("a muted feed isn't sent (it's paid by the minute), and sound after it is, with what came just before", async () => {
    const t = new Transcriber(events());
    await t.start();
    const ws = FakeSocket.instances[0];
    ws.open();
    for (let i = 0; i < 50; i++) t.send(silence(3200)); // 5 s of nothing
    expect(ws.audioBytes).toBe(0);
    t.send(chunk(3200));
    expect(ws.audioBytes).toBe(3200 * 6); // the half second before it, and it
  });

  it("keeps what was said during a reconnect and replays it on the new socket", async () => {
    const t = new Transcriber(events());
    await t.start();
    const first = FakeSocket.instances[0];
    first.open();
    t.send(chunk(100));
    first.drop();
    t.send(chunk(300));
    // The retry fires after 500 ms, then asks for a new token (a mocked fetch).
    await vi.advanceTimersByTimeAsync(600);
    await vi.advanceTimersByTimeAsync(0);
    const second = FakeSocket.instances[1];
    expect(second).toBeDefined();
    expect(second.audioBytes).toBe(0);
    second.open();
    expect(second.audioBytes).toBe(300);
    expect(t.audioSeconds).toBeCloseTo(400 / 32000);
  });

  it("refused at the door again and again: tries without the extra hints, until the hints change", async () => {
    const t = new Transcriber(events(), { mode: "sermon", keyterms: ["Chineke", "Olorun"] });
    await t.start();
    const asked = () => (fetch as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls.map((c) => JSON.parse(c[1].body).keyterms);
    // Three sockets closed before they ever opened (Harvesting Faith: 1006, every try).
    for (let i = 0; i < 3; i++) {
      FakeSocket.instances.at(-1)!.drop();
      await vi.advanceTimersByTimeAsync(6000);
    }
    expect(asked().slice(0, 3)).toEqual([["Chineke", "Olorun"], ["Chineke", "Olorun"], ["Chineke", "Olorun"]]);
    expect(asked()[3]).toEqual([]);
    expect(t.downBecause).toMatch(/extra hints left off/);
    // It opens without them; new hints are tried again.
    FakeSocket.instances.at(-1)!.open();
    await t.update({ mode: "sermon", keyterms: ["Jehovah"] });
    expect(asked().at(-1)).toEqual(["Jehovah"]);
  });

  it("a socket that opened and then dropped isn't a refusal: the hints stay", async () => {
    const t = new Transcriber(events(), { mode: "sermon", keyterms: ["Chineke"] });
    await t.start();
    for (let i = 0; i < 4; i++) {
      const ws = FakeSocket.instances.at(-1)!;
      ws.open();
      ws.drop();
      await vi.advanceTimersByTimeAsync(6000);
    }
    const calls = (fetch as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls;
    expect(calls.every((c) => JSON.parse(c[1].body).keyterms[0] === "Chineke")).toBe(true);
  });

  it("opens a new socket for new hints and keeps the audio from between", async () => {
    const t = new Transcriber(events(), { mode: "worship", keyterms: ["old"] });
    await t.start();
    const first = FakeSocket.instances[0];
    first.open();
    t.send(chunk(100));
    const updated = t.update({ mode: "worship", keyterms: ["new"] });
    t.send(chunk(300));
    await updated;
    const second = FakeSocket.instances[1];
    expect(second).toBeDefined();
    expect(first.readyState).toBe(3);
    second.open();
    expect(second.audioBytes).toBe(300);
    const body = JSON.parse((vi.mocked(fetch).mock.calls[1][1] as { body: string }).body) as { keyterms: string[] };
    expect(body.keyterms).toEqual(["new"]);
    // The old socket's close doesn't start a retry.
    first.drop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it("drops the oldest audio past the limit", async () => {
    const t = new Transcriber(events());
    await t.start();
    const ws = FakeSocket.instances[0];
    for (let i = 0; i < 130; i++) t.send(chunk(32000)); // 130 s
    expect(t.backlogSeconds).toBe(120);
    ws.open();
    // The live socket picks up from the last moments; the rest goes to a catch-up socket.
    expect(ws.audioBytes).toBe(INLINE_TAIL_S * 32000);
    await vi.advanceTimersByTimeAsync(0);
    const catchUp = FakeSocket.instances[1];
    catchUp.open();
    expect(catchUp.audioBytes).toBe(BACKLOG_MAX_BYTES - INLINE_TAIL_S * 32000);
  });

  it("after a long outage, the words from it are late (for the record), never live", async () => {
    const ev = { ...events(), onLate: vi.fn() };
    const t = new Transcriber(ev);
    await t.start();
    const live = FakeSocket.instances[0];
    for (let i = 0; i < 30; i++) t.send(chunk(32000)); // 30 s while the internet was down
    live.open();
    await vi.advanceTimersByTimeAsync(0);
    const catchUp = FakeSocket.instances[1];
    catchUp.open();
    catchUp.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: true, start: 3, duration: 2, channel: { alternatives: [{ transcript: "turn to John three" }] } }) });
    expect(ev.onLate).toHaveBeenCalledWith("turn to John three", expect.any(Number));
    expect(ev.onFinal).not.toHaveBeenCalled();
    // The live socket's own words are live.
    live.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: true, start: 0, duration: 1, channel: { alternatives: [{ transcript: "verse sixteen" }] } }) });
    expect(ev.onFinal).toHaveBeenCalledWith("verse sixteen", expect.any(Number));
    t.stop();
  });

  it("a short outage goes first on the live socket, as before", async () => {
    const t = new Transcriber(events());
    await t.start();
    const ws = FakeSocket.instances[0];
    for (let i = 0; i < 4; i++) t.send(chunk(32000)); // 4 s
    ws.open();
    expect(ws.audioBytes).toBe(4 * 32000);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.instances.length).toBe(1);
  });

  it("swaps a live socket that falls far behind for a fresh one, its last words late", async () => {
    const ev = { ...events(), onLate: vi.fn() };
    const t = new Transcriber(ev);
    await t.start();
    const first = FakeSocket.instances[0];
    first.open();
    // 30 s of audio sent; answers only up to 5 s in: 25 s behind.
    for (let s = 0; s < 30; s++) t.send(chunk(32000));
    for (let k = 0; k < 3; k++) {
      first.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: false, start: 4, duration: 1, channel: { alternatives: [{ transcript: "and the" }] } }) });
      t.send(chunk(32000));
      await vi.advanceTimersByTimeAsync(4000);
    }
    expect(FakeSocket.instances.length).toBe(2);
    expect(first.sent).toContain(JSON.stringify({ type: "CloseStream" }));
    first.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: true, start: 5, duration: 2, channel: { alternatives: [{ transcript: "old words" }] } }) });
    expect(ev.onLate).toHaveBeenCalledWith("old words", expect.any(Number));
    expect(ev.onFinal).not.toHaveBeenCalledWith("old words", expect.any(Number));
    t.stop();
  });

  it("connects again when the retries stall, instead of staying down (New Heritage, 2026-12-09)", async () => {
    const ev = events();
    const t = new Transcriber(ev);
    await t.start();
    FakeSocket.instances[0].open();
    // The next session request never answers, and nothing tries again by itself.
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(() => (++calls === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true, json: async () => ({ url: "wss://x", protocols: [], sampleRate: 16000 }) }))));
    FakeSocket.instances[0].drop();
    await vi.advanceTimersByTimeAsync(STALLED_MS - 5_000);
    expect(FakeSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(FakeSocket.instances).toHaveLength(2);
    FakeSocket.instances[1].open();
    expect(ev.onStatus).toHaveBeenLastCalledWith("live");
    // Live, the watchdog leaves it alone.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(FakeSocket.instances).toHaveLength(2);
    t.stop();
  });

  it("a session request that times out after the socket was swapped is tried again, not given up (New Heritage, 2026-12-09)", async () => {
    const ev = { ...events(), onLate: vi.fn() };
    const t = new Transcriber(ev);
    await t.start();
    const first = FakeSocket.instances[0];
    first.open();
    for (let s = 0; s < 30; s++) t.send(chunk(32000));
    // The next session request times out; later ones answer.
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(() => (++calls === 1 ? Promise.reject(new DOMException("signal timed out", "TimeoutError")) : Promise.resolve({ ok: true, json: async () => ({ url: "wss://x", protocols: [], sampleRate: 16000 }) }))));
    for (let k = 0; k < 3; k++) {
      first.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: false, start: 4, duration: 1, channel: { alternatives: [{ transcript: "and the" }] } }) });
      t.send(chunk(32000));
      await vi.advanceTimersByTimeAsync(4000);
    }
    await vi.advanceTimersByTimeAsync(6000);
    expect(ev.onStatus).not.toHaveBeenCalledWith("closed", expect.anything());
    const fresh = FakeSocket.instances.at(-1)!;
    expect(fresh).not.toBe(first);
    fresh.open();
    expect(ev.onStatus).toHaveBeenLastCalledWith("live");
    t.stop();
  });

  it("throws away the backlog on stop", async () => {
    const t = new Transcriber(events());
    await t.start();
    t.send(chunk(100));
    t.stop();
    expect(t.backlogSeconds).toBe(0);
    t.send(chunk(100));
    expect(t.backlogSeconds).toBe(0);
  });
});

describe("transcriber on a bad line", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ url: "wss://x", protocols: [], sampleRate: 16000 }) })));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("drops a socket that never opens and tries another", async () => {
    const ev = events();
    const t = new Transcriber(ev);
    await t.start();
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS + 1000);
    expect(FakeSocket.instances.length).toBe(2);
    // With why, for the listening gap it makes.
    expect(ev.onStatus).toHaveBeenCalledWith("reconnecting", "the transcription service didn't answer");
    expect(t.downBecause).toBe("the transcription service didn't answer");
    t.stop();
  });

  it("replaces a socket that takes audio but stops answering", async () => {
    const t = new Transcriber(events());
    await t.start();
    const first = FakeSocket.instances[0];
    first.open();
    // Audio every second, no answers.
    for (let s = 0; s < (SILENT_SOCKET_MS + 6000) / 1000; s++) {
      t.send(chunk(100));
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(FakeSocket.instances.length).toBe(2);
    t.send(chunk(100));
    FakeSocket.instances[1].open();
    expect(FakeSocket.instances[1].audioBytes).toBeGreaterThan(0);
    t.stop();
  });

  it("leaves a socket alone while it answers, or while no audio is being sent", async () => {
    const t = new Transcriber(events());
    await t.start();
    const ws = FakeSocket.instances[0];
    ws.open();
    for (let s = 0; s < 40; s++) {
      t.send(chunk(100));
      ws.onmessage?.({ data: JSON.stringify({ type: "Results", channel: { alternatives: [{ transcript: "" }] } }) });
      await vi.advanceTimersByTimeAsync(1000);
    }
    // Then quiet: no audio at all (waiting for a click).
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances.length).toBe(1);
    t.stop();
  });
});

describe("transcriber hearing on this computer while the connection is down", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ url: "wss://x", protocols: [], sampleRate: 16000 }) })));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const ears = (ready = true) => {
    const e = { ready, heard: [] as ArrayBuffer[], onHeard: null as ((text: string, from: number, to: number) => void) | null, stopHearing: vi.fn(), start: vi.fn(), stop: vi.fn() };
    return Object.assign(e, { hear: (pcm: ArrayBuffer) => void e.heard.push(pcm) });
  };

  it("its words are live; when the connection is back it takes up from the moment being spoken, and nothing to catch up", async () => {
    const ev = { ...events(), onLate: vi.fn() };
    const local = ears(true);
    const t = new Transcriber(ev, {}, local);
    await t.start();
    expect(local.start).toHaveBeenCalled();
    const live = FakeSocket.instances[0];
    for (let i = 0; i < 30; i++) t.send(chunk(32000)); // 30 s offline
    expect(local.heard).toHaveLength(30);
    expect(t.listeningHere).toBe(true);
    local.onHeard?.("turn to John three sixteen", Date.now() - 3000, Date.now() - 500);
    expect(ev.onFinal).toHaveBeenCalledWith("turn to John three sixteen", expect.any(Number), true);
    live.open();
    // Only the last moments go up; this computer finishes the rest.
    expect(live.audioBytes).toBe(INLINE_TAIL_S * 32000);
    expect(local.stopHearing).toHaveBeenCalledWith(INLINE_TAIL_S * 32000);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(t.listeningHere).toBe(false);
    // Back online: what this computer finishes just now is live; what it was behind on is for the record.
    local.onHeard?.("and verse seventeen", Date.now() - 5000, Date.now() - 2000);
    expect(ev.onFinal).toHaveBeenCalledWith("and verse seventeen", expect.any(Number), true);
    local.onHeard?.("said a while ago", Date.now() - 20000, Date.now() - 15000);
    expect(ev.onLate).toHaveBeenCalledWith("said a while ago", expect.any(Number));
    expect(ev.onFinal).not.toHaveBeenCalledWith("said a while ago", expect.any(Number));
    t.stop();
    expect(local.stop).toHaveBeenCalled();
  });

  it("ready only partway through a gap: it hears what was held so far too, so nothing is skipped", async () => {
    const local = ears(false);
    const t = new Transcriber({ ...events(), onLate: vi.fn() }, {}, local);
    await t.start();
    const live = FakeSocket.instances[0];
    for (let i = 0; i < 5; i++) t.send(chunk(32000));
    expect(local.heard).toHaveLength(0);
    local.ready = true;
    for (let i = 0; i < 25; i++) t.send(chunk(32000));
    expect(local.heard).toHaveLength(30);
    live.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.instances).toHaveLength(1);
    t.stop();
  });

  it("starts with no internet at all when it can listen here, and keeps trying", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const ev = events();
    const local = ears(true);
    const t = new Transcriber(ev, {}, local);
    await t.start();
    expect(ev.onStatus).toHaveBeenCalledWith("reconnecting", expect.any(String));
    t.send(chunk(32000));
    expect(local.heard).toHaveLength(1);
    t.stop();
  });

  it("without a way to listen here, no internet at the start still stops it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const t = new Transcriber(events());
    await expect(t.start()).rejects.toThrow();
  });
});
