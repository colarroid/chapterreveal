import { describe, expect, it } from "vitest";
import { backupBehind, BASE_FILES, BEHIND_NOTICE_S, LocalListener, LONG_PIECE_S, MAX_PIECE_S, MIN_PIECE_S, Pieces, V2_FILES, V2_MIN, v2Suits } from "./local-listen";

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
  it("v2 by default: not timed yet, or quick enough; Moonshine base only where v2 timed too slow, for a day", () => {
    const now = 1_000_000_000_000;
    expect(v2Suits(null, now)).toBe(true);
    expect(v2Suits({ base: 2.5, at: now }, now)).toBe(true);
    expect(v2Suits({ base: 5.5, v2: 3.0, at: now }, now)).toBe(true);
    expect(v2Suits({ base: 5.5, v2: V2_MIN - 0.4, at: now }, now)).toBe(false);
    // The next day it's tried again.
    expect(v2Suits({ base: 5.5, v2: V2_MIN - 0.4, at: now }, now + 25 * 3600_000)).toBe(true);
  });
});

describe("LocalListener picks its model when listening starts", () => {
  /** A worker that answers `load` as told (v2 can be made to fail), and records what it was asked. */
  function setUp(opts: { kept: string[]; v2Fails?: boolean; speed?: object }) {
    const asked: { type: string; model?: string }[] = [];
    class FakeWorker {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      postMessage(msg: { type: string; model?: string }) {
        asked.push(msg);
        if (msg.type !== "load") return;
        queueMicrotask(() =>
          this.onmessage?.({ data: msg.model === "v2" && opts.v2Fails ? { type: "failed", error: "missing file" } : { type: "ready", model: msg.model } }),
        );
      }
      terminate() {}
    }
    const store = new Map<string, string>();
    if (opts.speed) store.set("reedark-listen-speed", JSON.stringify(opts.speed));
    Object.assign(globalThis, {
      Worker: FakeWorker,
      location: { origin: "https://app.reedark.com" },
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
      caches: { open: async () => ({ match: async (url: string) => (opts.kept.includes(new URL(url).pathname) ? {} : undefined) }) },
    });
    return asked;
  }
  const settle = () => new Promise((r) => setTimeout(r, 20));
  const loads = (asked: { type: string; model?: string }[]) => asked.filter((m) => m.type === "load").map((m) => m.model);

  const BASE = BASE_FILES;

  it("v2 first, when all of it is here", async () => {
    const asked = setUp({ kept: V2_FILES });
    new LocalListener().start();
    await settle();
    expect(loads(asked)).toEqual(["v2"]);
  });

  it("v2 even before its download is in (fetched then), with no Moonshine base kept here", async () => {
    const asked = setUp({ kept: [] });
    new LocalListener().start();
    await settle();
    expect(loads(asked)).toEqual(["v2"]);
  });

  it("Moonshine base kept from before, while v2's download isn't all in yet (it couldn't load offline)", async () => {
    const asked = setUp({ kept: [...BASE, ...V2_FILES.slice(0, -1)] });
    new LocalListener().start();
    await settle();
    expect(loads(asked)).toEqual(["base"]);
  });

  it("v2 failing to load: Moonshine base if it's kept here, rather than no listening", async () => {
    const asked = setUp({ kept: [...V2_FILES, ...BASE], v2Fails: true });
    const l = new LocalListener();
    l.start();
    await settle();
    expect(loads(asked)).toEqual(["v2", "base"]);
    expect(l.ready).toBe(true);
  });

  it("v2 failing to load with no Moonshine base here: nothing more asked", async () => {
    const asked = setUp({ kept: V2_FILES, v2Fails: true });
    const l = new LocalListener();
    l.start();
    await settle();
    expect(loads(asked)).toEqual(["v2"]);
    expect(l.ready).toBe(false);
  });

  it("v2 timed too slow today: Moonshine base where it's kept, else v2 all the same", async () => {
    const slow = { base: 3, v2: V2_MIN - 0.5, at: Date.now() };
    let asked = setUp({ kept: [...V2_FILES, ...BASE], speed: slow });
    new LocalListener().start();
    await settle();
    expect(loads(asked)).toEqual(["base"]);
    asked = setUp({ kept: V2_FILES, speed: slow });
    new LocalListener().start();
    await settle();
    expect(loads(asked)).toEqual(["v2"]);
  });
});

describe("LocalListener shows the line being said, provisionally", () => {
  /** A worker that loads at once and holds each piece sent to it until answered. */
  function setUp(speed: number) {
    const sent: { id: number; secs: number }[] = [];
    const workers: { onmessage: ((e: { data: unknown }) => void) | null }[] = [];
    class FakeWorker {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor() {
        workers.push(this);
      }
      postMessage(msg: { type: string; id?: number; audio?: Float32Array; model?: string }) {
        if (msg.type === "load") queueMicrotask(() => this.onmessage?.({ data: { type: "ready", model: msg.model } }));
        if (msg.type === "hear") sent.push({ id: msg.id!, secs: msg.audio!.length / SR });
      }
      terminate() {}
    }
    const store = new Map<string, string>([["reedark-listen-speed", JSON.stringify({ v2: speed, base: speed * 2, at: Date.now() })]]);
    Object.assign(globalThis, {
      Worker: FakeWorker,
      location: { origin: "https://app.reedark.com" },
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
      caches: { open: async () => ({ match: async () => ({}) }) },
    });
    const answer = (id: number, text: string) => workers[workers.length - 1].onmessage?.({ data: { type: "heard", id, text } });
    return { sent, answer };
  }
  const settle = () => new Promise((r) => setTimeout(r, 20));
  let clock = 0;
  const speak = (l: LocalListener, tenths: number, loud = true) => {
    for (let i = 0; i < tenths; i++) {
      clock += 100;
      l.hear(frame(loud), clock);
    }
  };

  it("reads the line so far every couple of seconds, and the finished line replaces it", async () => {
    const { sent, answer } = setUp(3.5);
    const l = new LocalListener();
    const partials: string[] = [];
    const finals: string[] = [];
    l.onPartial = (t) => partials.push(t);
    l.onHeard = (t) => finals.push(t);
    l.start();
    await settle();
    speak(l, 12);
    expect(sent.length).toBe(1);
    expect(sent[0].secs).toBeGreaterThanOrEqual(1);
    answer(sent[0].id, "Turn with me");
    expect(partials).toEqual(["Turn with me"]);
    // More of the line, then the preacher pauses: the finished line goes to the model, and it replaces the provisional words.
    speak(l, 13);
    speak(l, 6, false);
    const final = sent[sent.length - 1];
    answer(final.id, "Turn with me to John 3:16.");
    expect(finals).toEqual(["Turn with me to John 3:16."]);
  });

  it("drops a provisional reading that comes back after its line finished, and never holds up the finished line", async () => {
    const { sent, answer } = setUp(3.5);
    const l = new LocalListener();
    const partials: string[] = [];
    l.onPartial = (t) => partials.push(t);
    l.onHeard = () => {};
    l.start();
    await settle();
    speak(l, 25);
    expect(sent.length).toBe(1);
    // The line finishes while the provisional reading is out.
    speak(l, 6, false);
    expect(sent.length).toBe(1);
    answer(sent[0].id, "Turn with");
    expect(partials).toEqual([]);
    // The finished line goes straight after.
    expect(sent.length).toBe(2);
  });

  it("not on a computer too slow for a quick reading", async () => {
    // Moonshine base, the faster, at 0.6x here: a second of speech would take 1.7 s to read.
    const { sent } = setUp(0.3);
    const l = new LocalListener();
    l.onPartial = () => {};
    l.start();
    await settle();
    speak(l, 12);
    expect(sent.length).toBe(0);
  });
});

describe("the backup falling behind (City of Christ Arepo, 2026-12-17: 0.3x real time)", () => {
  it("says so once this much speech is waiting for it, and not before", () => {
    const l = new LocalListener();
    const priv = l as unknown as { queue: { audio: Float32Array; at: number }[]; busy: boolean; next: () => void };
    priv.busy = true;
    priv.queue = [{ audio: new Float32Array(16000 * (BEHIND_NOTICE_S - 2)), at: 0 }];
    priv.next();
    expect(backupBehind.get()).toBe(false);
    priv.queue.push({ audio: new Float32Array(16000 * 4), at: 0 });
    priv.next();
    expect(backupBehind.get()).toBe(true);
    priv.queue = [];
    priv.next();
    expect(backupBehind.get()).toBe(false);
  });
});
