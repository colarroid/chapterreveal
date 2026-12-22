import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BACKLOG_MAX_BYTES, CATCH_UP_AFTER_MS, INLINE_TAIL_S, OPEN_TIMEOUT_MS, SILENT_SOCKET_MS, STALLED_MS, Transcriber } from "./transcriber";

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
    // Two sockets closed before they ever opened (Harvesting Faith: 1006, every try).
    for (let i = 0; i < 2; i++) {
      FakeSocket.instances.at(-1)!.drop();
      await vi.advanceTimersByTimeAsync(6000);
    }
    expect(asked().slice(0, 2)).toEqual([["Chineke", "Olorun"], ["Chineke", "Olorun"]]);
    expect(asked()[2]).toEqual([]);
    expect(t.downBecause).toMatch(/extra hints left off/);
    // It opens without them; new hints are tried again.
    FakeSocket.instances.at(-1)!.open();
    await t.update({ mode: "sermon", keyterms: ["Jehovah"] });
    expect(asked().at(-1)).toEqual(["Jehovah"]);
    // The same hints again: nothing to open again for.
    const n = asked().length;
    await t.update({ mode: "sermon", keyterms: ["Jehovah"] });
    expect(asked()).toHaveLength(n);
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
    for (let i = 0; i < 610; i++) t.send(chunk(32000)); // 610 s
    expect(t.backlogSeconds).toBe(BACKLOG_MAX_BYTES / 32000);
    ws.open();
    // The live socket picks up from the last moments; the rest goes to a catch-up socket.
    expect(ws.audioBytes).toBe(INLINE_TAIL_S * 32000);
    t.stop();
  });

  it("after a long outage, the words from it are late (for the record), never live, and go up without crowding the live ones", async () => {
    const ev = { ...events(), onLate: vi.fn(), onSettled: vi.fn() };
    const t = new Transcriber(ev);
    await t.start();
    const live = FakeSocket.instances[0];
    for (let i = 0; i < 30; i++) t.send(chunk(32000)); // 30 s while the internet was down
    live.open();
    let said = INLINE_TAIL_S;
    const talk = async (ms: number) => {
      for (let i = 0; i < ms; i += 1000) {
        t.send(chunk(32000));
        live.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: false, start: said++, duration: 1, channel: { alternatives: [{ transcript: "" }] } }) });
        await vi.advanceTimersByTimeAsync(1000);
      }
    };
    await talk(CATCH_UP_AFTER_MS);
    const catchUp = FakeSocket.instances[1];
    catchUp.open();
    await talk(5000);
    // Twice as fast as it was said, not all at once.
    expect(catchUp.audioBytes).toBeGreaterThan(8 * 32000);
    expect(catchUp.audioBytes).toBeLessThan(13 * 32000);
    await talk(12000);
    expect(catchUp.audioBytes).toBe(28 * 32000);
    expect(catchUp.sent.at(-1)).toBe(JSON.stringify({ type: "CloseStream" }));
    catchUp.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: true, start: 3, duration: 2, channel: { alternatives: [{ transcript: "turn to John three" }] } }) });
    catchUp.onmessage?.({ data: JSON.stringify({ type: "Metadata" }) });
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

  it("its words are live; when the connection is back it takes up from the moment being spoken", async () => {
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
    expect(ev.onLate).toHaveBeenCalledWith("said a while ago", expect.any(Number), true);
    expect(ev.onFinal).not.toHaveBeenCalledWith("said a while ago", expect.any(Number));
    t.stop();
    expect(local.stop).toHaveBeenCalled();
  });

  describe("hears the gap again once the connection is back", () => {
    const heard = (ws: FakeSocket, start: number, transcript: string) => ws.onmessage?.({ data: JSON.stringify({ type: "Results", is_final: true, start, duration: 2, channel: { alternatives: [{ transcript }] } }) });
    /** 20 s offline, heard here, then the connection back and the catch-up socket asked for. */
    const back = async () => {
      const ev = { ...events(), onLate: vi.fn(), onSettled: vi.fn() };
      const t = new Transcriber(ev, {}, ears(true));
      await t.start();
      const began = Date.now();
      for (let i = 0; i < 20; i++) {
        t.send(chunk(32000));
        await vi.advanceTimersByTimeAsync(100);
      }
      FakeSocket.instances[0].open();
      await vi.advanceTimersByTimeAsync(CATCH_UP_AFTER_MS);
      return { ev, t, began };
    };
    const live = () => FakeSocket.instances[0];

    it("its words are given to keep in place of this computer's", async () => {
      const { ev, t } = await back();
      const again = FakeSocket.instances[1];
      again.open();
      await vi.advanceTimersByTimeAsync(11_000);
      expect(again.audioBytes).toBe(18 * 32000);
      heard(again, 1, "turn with me to Hosea ten twelve");
      expect(ev.onSettled).not.toHaveBeenCalled(); // not until it's all heard
      again.onmessage?.({ data: JSON.stringify({ type: "Metadata" }) });
      expect(ev.onSettled).toHaveBeenCalledTimes(1);
      const [from, to, lines] = ev.onSettled.mock.calls[0];
      expect(to).toBeGreaterThan(from);
      expect(lines).toEqual([{ text: "turn with me to Hosea ten twelve", at: expect.any(Number) }]);
      expect(ev.onFinal).not.toHaveBeenCalled();
      expect(ev.onLate).not.toHaveBeenCalled();
      t.stop();
    });

    it("cut off, it's tried again; failing for good, this computer's words stand", async () => {
      const { ev, t } = await back();
      for (let i = 1; i <= 3; i++) {
        const again = FakeSocket.instances[i];
        expect(again).toBeDefined();
        again.open();
        await vi.advanceTimersByTimeAsync(2000);
        heard(again, 0, "half of it");
        again.drop();
        await vi.advanceTimersByTimeAsync(CATCH_UP_AFTER_MS * 2);
      }
      expect(FakeSocket.instances).toHaveLength(4);
      expect(ev.onSettled).toHaveBeenCalledTimes(1);
      expect(ev.onSettled.mock.calls[0][2]).toBeNull();
      t.stop();
    });

    it("a gap longer than what's kept: the oldest of its own lines are settled as they are, an earlier gap's left alone", async () => {
      const { ev, t } = await back();
      live().drop();
      const began = Date.now();
      for (let i = 0; i < 660; i++) {
        t.send(chunk(32000));
        vi.setSystemTime(Date.now() + 1000);
      }
      expect(ev.onSettled.mock.calls.length).toBeGreaterThan(0);
      let from = began;
      for (const [a, b, lines] of ev.onSettled.mock.calls) {
        expect(a).toBeGreaterThanOrEqual(from - 1000);
        expect(b).toBeGreaterThan(a);
        expect(lines).toBeNull();
        from = b;
      }
      expect(from).toBeLessThan(began + 70_000);
      t.stop();
    });

    it("nothing heard in it: this computer's words stand", async () => {
      const { ev, t } = await back();
      FakeSocket.instances[1].open();
      await vi.advanceTimersByTimeAsync(11_000);
      FakeSocket.instances[1].onmessage?.({ data: JSON.stringify({ type: "Metadata" }) });
      expect(ev.onSettled.mock.calls[0][2]).toBeNull();
      t.stop();
    });

    it("waits while the live words trail, and stops when the connection goes again", async () => {
      const { ev, t } = await back();
      const again = FakeSocket.instances[1];
      again.open();
      await vi.advanceTimersByTimeAsync(1000);
      for (let i = 0; i < 6; i++) t.send(chunk(32000));
      live().onmessage?.({ data: JSON.stringify({ type: "Results", is_final: false, start: 0, duration: 1, channel: { alternatives: [{ transcript: "" }] } }) });
      const so = again.audioBytes;
      await vi.advanceTimersByTimeAsync(2000);
      expect(again.audioBytes).toBe(so);
      live().drop();
      await vi.advanceTimersByTimeAsync(300);
      expect(again.readyState).toBe(3);
      expect(ev.onSettled).not.toHaveBeenCalled(); // still to come, with the connection
      t.stop();
      // The service over: whatever wasn't heard again stands as it was.
      expect(ev.onSettled).toHaveBeenLastCalledWith(0, Infinity, null);
    });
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
