import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BACKLOG_MAX_BYTES, OPEN_TIMEOUT_MS, SILENT_SOCKET_MS, Transcriber } from "./transcriber";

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

const chunk = (bytes: number) => new ArrayBuffer(bytes);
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
    expect(ws.audioBytes).toBe(BACKLOG_MAX_BYTES);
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

