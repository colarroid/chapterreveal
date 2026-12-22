"use client";

// Listening with no internet: while the transcription connection is down,
// the sermon is transcribed on this computer by a small open speech model
// (Moonshine base, MIT licence, public/listen-offline), so verses are still
// found and the record still has the words. On a recorded 49-minute sermon
// (Pastor Poju Oyemade, 2026-11-22), against YouTube's captions: 85.5% of
// words the same, 22 of 25 verse references found, one misheard (Jeremiah
// 15:17 as 1 John 5:17); so verses named in its words are cards for the
// operator, never put up by themselves (Detection.offline). About 6x faster
// than speech on one core in a browser on a fast computer. Not as good as the
// online transcriber, so it only fills the gaps.
//
// Moonshine v2 streaming small hears more (88%, 24 of 25), so it comes first:
// fetched first (behind the console, lib/offline-kit.ts) and the one
// listening. It's half as fast, which the computers churches project from
// keep up with; it's timed on a short clip once a day (LISTEN_SPEED).
// Moonshine base is fetched after it, as the fallback: if v2 times too slow
// (V2_MIN), falls behind the preacher (V2_BEHIND_S), or doesn't load, base
// takes over where it's in. Every gap's record says which model listened and
// how fast (speed(), listening_gaps.detail).
//
// The speech is cut at pauses into pieces of a few seconds, transcribed in a
// worker one at a time; each piece's words arrive as a finished line. The
// files (v2 about 166 MB, then base about 66 MB) are fetched behind the
// console the first time (lib/offline-kit.ts) and kept in this browser.

import { fixHeard, withoutNonsense } from "./offline-words";
import type { LocalEars } from "./transcriber";

/** Speech cut out for the model, with when it was said (ms since 1970). */
export interface Piece {
  audio: Float32Array;
  from: number;
  to: number;
}

/** A piece is cut at the first pause after this much speech... */
export const MIN_PIECE_S = 2;
/**
 * ...and with no pause by here, at the quietest moment since MIN_PIECE_S
 * (between two words, most likely), not mid-word: a word cut in two was
 * lost, and the words around it often with it ("Deuteronomy chapter 32
 * verse 13" gone at Pastor Poju Oyemade's 2026-11-22 service).
 */
export const LONG_PIECE_S = 9;
/** Never longer than this (the model is best on short pieces). */
export const MAX_PIECE_S = 15;
/** Between words: quiet at least this long counts as a gap to cut at, past LONG_PIECE_S. */
const GAP_S = 0.2;
/** Quiet this long is a pause. */
export const PAUSE_S = 0.4;
/** Of a piece this quiet throughout, nothing is said: it isn't transcribed. */
const SILENT_RMS = 0.004;

/**
 * Cuts 16-bit audio into pieces at pauses. A pause is quiet compared with the
 * room (the quietest recent moments, the noise floor) and with the speech
 * just before it, so a desk feed with hiss and a quiet microphone both work.
 */
export class Pieces {
  /** The audio gathered, as it came (about 100 ms each), with each one's loudness. */
  private parts: { f: Float32Array; rms: number; at: number }[] = [];
  private length = 0;
  private quietFor = 0;
  private floor = Infinity;
  /** The loudest recent moment, fading: speech is near it, a pause far below. */
  private peak = 0;

  constructor(
    private sampleRate = 16000,
    /** When a piece without a pause is cut (LONG_PIECE_S, MAX_PIECE_S): settable to measure other lengths. */
    private limits = { long: LONG_PIECE_S, max: MAX_PIECE_S },
  ) {}

  /** Audio captured at `at` (ms since 1970, its start); the pieces it completes. */
  push(pcm: ArrayBuffer, at: number): Piece[] {
    const ints = new Int16Array(pcm);
    const f = new Float32Array(ints.length);
    let sum = 0;
    for (let i = 0; i < ints.length; i++) {
      f[i] = ints[i] / 32768;
      sum += f[i] * f[i];
    }
    const rms = Math.sqrt(sum / Math.max(1, ints.length));
    // The floor follows the quietest moments down at once and creeps up slowly.
    this.floor = Math.min(rms, this.floor === Infinity ? rms : this.floor * 1.002 + 0.00002);
    this.parts.push({ f, rms, at });
    this.length += f.length;
    this.peak = Math.max(rms, this.peak * 0.97);
    // Quiet for the room, and well below the speech just before (so a line that
    // started the listening, when the floor is still the speech, isn't all "pause").
    const quiet = rms < Math.max(this.floor * 2.5, 0.002) && rms < this.peak * 0.25;
    this.quietFor = quiet ? this.quietFor + f.length : 0;
    const seconds = this.length / this.sampleRate;
    if (seconds >= MIN_PIECE_S && this.quietFor >= PAUSE_S * this.sampleRate) {
      const piece = this.take(this.parts.length);
      return piece ? [piece] : [];
    }
    if (seconds >= this.limits.long) {
      // No pause: a short gap between words (GAP_S, quiet), else, out of
      // time, the quietest moment since MIN_PIECE_S. The rest starts the next piece.
      const gap = Math.max(1, Math.round((GAP_S * this.sampleRate) / f.length));
      let cut = -1;
      let low = Infinity;
      let run = 0;
      let into = 0;
      for (let i = 0; i < this.parts.length - 1; i++) {
        into += this.parts[i].f.length;
        const dip = this.parts[i].rms < Math.max(this.floor * 3, this.peak * 0.2);
        run = dip ? run + 1 : 0;
        if (into < MIN_PIECE_S * this.sampleRate) continue;
        if (run >= gap) cut = i + 1;
      }
      if (cut < 0 && seconds >= this.limits.max) {
        into = 0;
        for (let i = 0; i < this.parts.length - 1; i++) {
          into += this.parts[i].f.length;
          // The latest of equally quiet moments: the piece as long as it can be.
          if (into >= MIN_PIECE_S * this.sampleRate && this.parts[i].rms <= low) {
            low = this.parts[i].rms;
            cut = i + 1;
          }
        }
      }
      if (cut > 0) {
        const piece = this.take(cut);
        return piece ? [piece] : [];
      }
    }
    return [];
  }

  /** The first `count` parts as a piece, if anything was said in them; the rest stay. */
  private take(count: number): Piece | null {
    const taken = this.parts.slice(0, count);
    this.parts = this.parts.slice(count);
    const n = taken.reduce((x, p) => x + p.f.length, 0);
    this.length -= n;
    this.quietFor = Math.min(this.quietFor, this.length);
    if (!taken.length) return null;
    const audio = new Float32Array(n);
    let o = 0;
    for (const p of taken) {
      audio.set(p.f, o);
      o += p.f.length;
    }
    const said = taken.some((p) => p.rms >= SILENT_RMS);
    const from = taken[0].at;
    const to = from + (n / this.sampleRate) * 1000;
    return said ? { audio, from, to } : null;
  }

  /**
   * The connection is back: what's gathered becomes a piece now, less its
   * last `tailSamples` (the moment being spoken, which the connection takes).
   */
  finish(tailSamples: number): Piece | null {
    let keep = this.length - tailSamples;
    if (keep < this.sampleRate * 0.3) {
      this.drop();
      return null;
    }
    let count = 0;
    while (count < this.parts.length && keep > 0) keep -= this.parts[count++].f.length;
    const piece = this.take(count);
    this.drop();
    return piece;
  }

  /** What's gathered and not yet a piece (the line being said now), for a provisional reading; null when too little. */
  peek(minSeconds: number): Float32Array | null {
    if (this.length < minSeconds * this.sampleRate || !this.parts.some((p) => p.rms >= SILENT_RMS)) return null;
    const audio = new Float32Array(this.length);
    let o = 0;
    for (const p of this.parts) {
      audio.set(p.f, o);
      o += p.f.length;
    }
    return audio;
  }

  /** Bytes (16-bit) held that aren't in a piece yet. */
  get pendingBytes(): number {
    return this.length * 2;
  }

  drop() {
    this.parts = [];
    this.length = 0;
    this.quietFor = 0;
  }
}

type ListenModel = "base" | "v2";
type Reply =
  | { type: "ready"; model: ListenModel }
  | { type: "failed"; error: string }
  | { type: "heard"; id: number; text: string }
  | { type: "speed"; model: ListenModel; times: number; error?: string };

/**
 * Where this computer keeps how fast its models heard the clip (times faster
 * than speech) and when: the console's downloads read it to fetch v2 only
 * for a computer that can keep up with it.
 */
export const LISTEN_SPEED = "reedark-listen-speed";
/** v2 must be at least this fast on the clip, here, to listen (on a fast server core: 3.0, Moonshine base 5.5). */
export const V2_MIN = 2;
/** Speech waiting this long for v2: it's falling behind, and Moonshine base takes over for the rest of the service. */
export const V2_BEHIND_S = 15;
/**
 * While a line is still being said, it's read every this often and shown as
 * provisional words (grey), so the operator sees the sermon as it goes rather
 * than only when the preacher pauses (up to 9 s, then the model): only when
 * nothing finished is waiting, and only if it's quick (PARTIAL_MAX_S), so a
 * finished line is never held up. Verses and commands come from finished
 * lines only, as before.
 */
export const PARTIAL_EVERY_MS = 2000;
/**
 * A provisional reading longer than this (at this computer's speed) isn't
 * started: the finished line would wait for it. On the 49-minute test sermon
 * at 3.5x (2026-12-01): a line's first words seen after 1.9 s typically (9
 * in 10 within 3.2 s), not 6.2 s (11.1 s), and finished lines as quick as
 * without (1.4 s after the pause); at 1.2 s they came later (1.6 s).
 */
const PARTIAL_MAX_S = 0.8;
/** Too little said yet to read. */
const PARTIAL_MIN_S = 1;
/** The clip is timed once a day, not every service. */
const SPEED_EVERY_MS = 24 * 3600_000;

export interface ListenSpeed {
  base?: number;
  v2?: number;
  at: number;
}
export function listenSpeed(): ListenSpeed | null {
  try {
    const v = JSON.parse(localStorage.getItem(LISTEN_SPEED) ?? "null") as ListenSpeed | null;
    return v && typeof v.at === "number" ? v : null;
  } catch {
    return null;
  }
}
function saveSpeed(change: Partial<ListenSpeed>) {
  try {
    localStorage.setItem(LISTEN_SPEED, JSON.stringify({ ...listenSpeed(), ...change, at: Date.now() }));
  } catch {}
}
/** Whether v2 suits this computer: unless it timed v2 too slow, in the last day. Not timed yet, it does. */
export const v2Suits = (s: ListenSpeed | null, now = Date.now()) => !s || s.v2 === undefined || s.v2 >= V2_MIN || now - s.at > SPEED_EVERY_MS;

// Whether this computer is listening for itself now (the offline notice says so).
let hearingNow = false;
const watchers = new Set<() => void>();
function setHearing(on: boolean) {
  if (hearingNow === on && (on || !behindNow)) return;
  hearingNow = on;
  if (!on) behindNow = false;
  for (const w of watchers) w();
}
/**
 * The backup falling behind the preacher on this computer: this much speech waiting for it. At City of Christ
 * Arepo (2026-12-17) it ran at 0.3x real time during five dropouts, too slow to cover them, and nobody knew why
 * the verses didn't follow. The notice says so, and to close other apps.
 */
export const BEHIND_NOTICE_S = 12;
let behindNow = false;
function setBehind(on: boolean) {
  if (behindNow === on) return;
  behindNow = on;
  for (const w of watchers) w();
}
/** Whether the backup is falling behind now (BEHIND_NOTICE_S). */
export const backupBehind = {
  get: () => behindNow,
  subscribe: (fn: () => void) => listeningHere.subscribe(fn),
};
export const listeningHere = {
  get: () => hearingNow,
  subscribe(fn: () => void) {
    watchers.add(fn);
    return () => void watchers.delete(fn);
  },
};

/** The speech model in its worker, fed while the connection is down. */
/** The v2 files, if this computer has them (fetched by lib/offline-kit.ts). */
export const V2_PATH = "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/";
export const LISTEN_CACHE = "reedark-listen-offline-v1";
/** Every file of v2 (as lib/offline-kit.ts fetches them). */
export const V2_FILES = ["config.json", "generation_config.json", "preprocessor_config.json", "processor_config.json", "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json", "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"].map((f) => V2_PATH + f);
/** Moonshine base's files: the fallback, fetched after v2. */
export const BASE_FILES = ["config.json", "generation_config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json", "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"].map((f) => "/listen-offline/models/onnx-community/moonshine-base-ONNX/" + f);
/** Whether all of these files are kept here: a download cut short leaves some, and the model couldn't load offline. */
async function allHere(files: string[]): Promise<boolean> {
  try {
    const c = await caches.open(LISTEN_CACHE);
    for (const f of files) if (!(await c.match(new URL(f, location.origin).href))) return false;
    return true;
  } catch {
    return false;
  }
}
const v2Here = () => allHere(V2_FILES);
const baseHere = () => allHere(BASE_FILES);

export class LocalListener implements LocalEars {
  private worker: Worker | null = null;
  private loaded = false;
  /** The model listening now, and whether v2 was given up on this service. */
  private model: ListenModel = "base";
  /** The model asked for last: v2 failing to load falls back to Moonshine base. */
  private asked: ListenModel = "base";
  private v2Off = false;
  private pieces = new Pieces();
  private nextId = 1;
  /** Pieces waiting for the model, oldest first; one is with it at a time. */
  private queue: Piece[] = [];
  private busy = false;
  private sent = new Map<number, Piece & { secs: number }>();
  /** Speech transcribed, and the model's time on it, since speed() last said. */
  private heardS = 0;
  private busyMs = 0;
  private sentAt = 0;
  /** How fast the model reads here (times real time), from the finished lines: whether a provisional reading is quick enough. */
  private rate = 0;
  /** The provisional reading out now, if any, and whether a finished line has come since it was sent (then it's out of date). */
  private partial: { id: number; stale: boolean } | null = null;
  private partialAt = -Infinity;
  onHeard: ((text: string, from: number, to: number) => void) | null = null;
  /** The line being said now, as far as it's been read: provisional, replaced by the finished line. */
  onPartial: ((text: string) => void) | null = null;

  get ready() {
    return this.loaded;
  }

  /** Loads the model (from this browser after the first time). */
  start() {
    if (this.worker || typeof Worker === "undefined") return;
    try {
      this.worker = new Worker("/listen-offline/worker.mjs", { type: "module" });
    } catch {
      return;
    }
    this.worker.onmessage = (e: MessageEvent<Reply>) => {
      const msg = e.data;
      if (msg.type === "ready") {
        const first = !this.loaded;
        this.loaded = true;
        this.model = msg.model;
        // Its speed here from the daily timing, until finished lines say (for provisional words from the start).
        this.rate ||= listenSpeed()?.[msg.model] ?? 0;
        if (first) this.timeIt();
        else if (msg.model === "v2") this.worker?.postMessage({ type: "calibrate" });
      } else if (msg.type === "speed") this.timed(msg.model, msg.times);
      else if (msg.type === "failed") {
        if (this.asked === "v2" && !this.v2Off) {
          this.v2Off = true;
          void baseHere().then((kept) => {
            if (!kept) return this.failed(msg.error);
            console.warn("Offline listening: v2 didn't load, Moonshine base kept here instead:", msg.error);
            this.load("base");
          });
          return;
        }
        this.failed(msg.error);
      } else if (msg.type === "heard" && this.partial?.id === msg.id) {
        // A provisional reading: shown unless a finished line came meanwhile.
        const { stale } = this.partial;
        this.partial = null;
        this.busy = false;
        const words = stale ? "" : withoutNonsense(msg.text);
        if (words) this.onPartial?.(fixHeard(words));
        this.next();
      } else if (msg.type === "heard") {
        const piece = this.sent.get(msg.id);
        this.sent.delete(msg.id);
        this.busy = false;
        if (piece) {
          this.heardS += piece.secs;
          this.busyMs += performance.now() - this.sentAt;
          const took = (performance.now() - this.sentAt) / 1000;
          if (took > 0) this.rate = this.rate ? this.rate * 0.7 + (piece.secs / took) * 0.3 : piece.secs / took;
        }
        // Its usual slips over references put right first ("look 179": Luke 1:79).
        // And before that, what it made up over music taken out ("I'm a priest. I'm a priest. I'm a priest…").
        const words = withoutNonsense(msg.text);
        if (piece && words) this.onHeard?.(fixHeard(words), piece.from, piece.to);
        // Nothing real in it: the provisional words shown for it go.
        else if (piece && msg.text) this.onPartial?.("");
        this.next();
      }
    };
    // v2, unless it isn't all here yet or doesn't suit this computer and Moonshine base is kept here from before.
    const worker = this.worker;
    void (async () => {
      const base = !(v2Suits(listenSpeed()) && (await v2Here())) && (await baseHere());
      if (this.worker === worker) this.load(base ? "base" : "v2");
    })();
  }

  /** Times the model listening on the clip (once a day); with Moonshine base, tries v2 if it's in now. */
  private timeIt() {
    const s = listenSpeed();
    const timedToday = s && Date.now() - s.at <= SPEED_EVERY_MS && (this.model === "v2" ? s.v2 !== undefined : s.base !== undefined);
    if (!timedToday) this.worker?.postMessage({ type: "calibrate" });
    else void this.tryV2();
  }

  private timed(model: ListenModel, times: number) {
    if (!times) return;
    saveSpeed(model === "base" ? { base: times } : { v2: times });
    if (model === "base") void this.tryV2();
    // Too slow here to keep up: Moonshine base.
    else if (times < V2_MIN) this.useBase();
  }

  private async tryV2() {
    if (this.v2Off || this.model === "v2" || !v2Suits(listenSpeed()) || !(await v2Here())) return;
    this.load("v2");
  }

  private load(model: ListenModel) {
    this.asked = model;
    this.worker?.postMessage({ type: "load", model });
  }

  private failed(error: string) {
    console.warn("Offline listening unavailable:", error);
    this.worker?.terminate();
    this.worker = null;
  }

  /** Moonshine base for the rest of the service, where it's kept here; else v2 carries on. */
  private useBase() {
    if (this.v2Off || this.model !== "v2") return;
    this.v2Off = true;
    void baseHere().then((kept) => kept && this.load("base"));
  }

  hear(pcm: ArrayBuffer, at: number) {
    if (!this.loaded) return;
    setHearing(true);
    for (const piece of this.pieces.push(pcm, at)) {
      this.queue.push(piece);
      // A finished line: the provisional words out now are out of date.
      if (this.partial) this.partial.stale = true;
    }
    this.next();
    this.readSoFar();
  }

  private next() {
    const waiting = this.queue.reduce((s, p) => s + p.audio.length / 16000, 0);
    setBehind(waiting >= BEHIND_NOTICE_S);
    // v2 falling behind the preacher: Moonshine base for the rest of the service.
    if (this.model === "v2" && waiting > V2_BEHIND_S) this.useBase();
    if (this.busy || !this.worker) return;
    const piece = this.queue.shift();
    if (!piece) return;
    this.busy = true;
    const id = this.nextId++;
    this.sent.set(id, { ...piece, audio: new Float32Array(0), secs: piece.audio.length / 16000 });
    this.sentAt = performance.now();
    this.worker.postMessage({ type: "hear", id, audio: piece.audio }, [piece.audio.buffer]);
  }

  /** The line being said now, read for provisional words: when the model's free and it'd be quick (PARTIAL_EVERY_MS). */
  private readSoFar() {
    if (!this.onPartial || !this.worker || this.busy || this.queue.length || !this.rate) return;
    const now = performance.now();
    if (now - this.partialAt < PARTIAL_EVERY_MS) return;
    const audio = this.pieces.peek(PARTIAL_MIN_S);
    if (!audio || audio.length / 16000 / this.rate > PARTIAL_MAX_S) return;
    this.partialAt = now;
    this.busy = true;
    const id = this.nextId++;
    this.partial = { id, stale: false };
    this.worker.postMessage({ type: "hear", id, audio }, [audio.buffer]);
  }

  /**
   * How fast the model kept up since this was last asked, for the gap's
   * record ("5.8x real time over 240 s, 4 s waiting"): whether a church's
   * computer can take a bigger, better model. Null with too little heard to say.
   */
  speed(): string | null {
    if (this.heardS < 5 || this.busyMs <= 0) return null;
    const waiting = this.queue.reduce((s, p) => s + p.audio.length / 16000, 0);
    const out = `${this.model === "v2" ? "v2 " : ""}${(this.heardS / (this.busyMs / 1000)).toFixed(1)}x real time over ${Math.round(this.heardS)} s${waiting >= 5 ? `, ${Math.round(waiting)} s waiting` : ""}`;
    this.heardS = 0;
    this.busyMs = 0;
    return out;
  }

  stopHearing(tailBytes: number) {
    // What's gathered is heard now, up to the moment being spoken (the
    // connection that's back takes that); pieces already cut are finished.
    const last = this.pieces.finish(tailBytes / 2);
    if (last) this.queue.push(last);
    this.next();
    setHearing(false);
  }

  stop() {
    this.worker?.terminate();
    this.worker = null;
    this.loaded = false;
    this.queue = [];
    this.sent.clear();
    this.busy = false;
    this.partial = null;
    this.pieces.drop();
    this.onHeard = null;
    setHearing(false);
  }
}
