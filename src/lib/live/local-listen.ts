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
// Moonshine v2 streaming small hears more (88%, 24 of 25) but at half the
// speed, so each computer chooses for itself (LISTEN_SPEED): it times today's
// model on a short clip when listening starts; one quick enough fetches v2 in
// the background next time the console opens (lib/offline-kit.ts), listens
// with it once it's in and times it too, and goes back to Moonshine base for
// the rest of the service if v2 falls behind (V2_BEHIND_S). Every gap's record
// says which model listened and how fast (speed(), listening_gaps.detail).
//
// The speech is cut at pauses into pieces of a few seconds, transcribed in a
// worker one at a time; each piece's words arrive as a finished line. The
// files (about 80 MB) are fetched when the consoles open (lib/offline-kit.ts) and kept in
// this browser.

import { fixHeard } from "./offline-words";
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

  constructor(private sampleRate = 16000) {}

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
    if (seconds >= LONG_PIECE_S) {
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
      if (cut < 0 && seconds >= MAX_PIECE_S) {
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
/** Moonshine base at least this fast on the clip: v2 (about half as fast) should keep up, with room. On a fast server core: base 5.5, v2 3.0. */
export const BASE_FOR_V2 = 4;
/** v2 must be at least this fast on the clip, here, to listen. */
export const V2_MIN = 2;
/** Speech waiting this long for v2: it's falling behind, and Moonshine base takes over for the rest of the service. */
export const V2_BEHIND_S = 15;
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
/** Whether this computer is quick enough for v2, by its last timing. */
export const quickEnoughForV2 = (s: ListenSpeed | null) => !!s && (s.base ?? 0) >= BASE_FOR_V2 && (s.v2 === undefined || s.v2 >= V2_MIN);

// Whether this computer is listening for itself now (the offline notice says so).
let hearingNow = false;
const watchers = new Set<() => void>();
function setHearing(on: boolean) {
  if (hearingNow === on) return;
  hearingNow = on;
  for (const w of watchers) w();
}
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
async function v2Here(): Promise<boolean> {
  try {
    const c = await caches.open(LISTEN_CACHE);
    return !!(await c.match(new URL(`${V2_PATH}onnx/decoder_model_merged_quantized.onnx`, location.origin).href));
  } catch {
    return false;
  }
}

export class LocalListener implements LocalEars {
  private worker: Worker | null = null;
  private loaded = false;
  /** The model listening now, and whether v2 was given up on this service. */
  private model: ListenModel = "base";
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
  onHeard: ((text: string, from: number, to: number) => void) | null = null;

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
        if (first) this.timeIt();
        else if (msg.model === "v2") this.worker?.postMessage({ type: "calibrate" });
      } else if (msg.type === "speed") this.timed(msg.model, msg.times);
      else if (msg.type === "failed") {
        console.warn("Offline listening unavailable:", msg.error);
        this.worker?.terminate();
        this.worker = null;
      } else if (msg.type === "heard") {
        const piece = this.sent.get(msg.id);
        this.sent.delete(msg.id);
        this.busy = false;
        if (piece) {
          this.heardS += piece.secs;
          this.busyMs += performance.now() - this.sentAt;
        }
        // Its usual slips over references put right first ("look 179": Luke 1:79).
        if (piece && msg.text) this.onHeard?.(fixHeard(msg.text), piece.from, piece.to);
        this.next();
      }
    };
    this.worker.postMessage({ type: "load" });
  }

  /** Times Moonshine base on the clip (once a day), then tries v2 if it's here and this computer is quick enough. */
  private timeIt() {
    const s = listenSpeed();
    if (!s || s.base === undefined || Date.now() - s.at > SPEED_EVERY_MS) this.worker?.postMessage({ type: "calibrate" });
    else void this.tryV2();
  }

  private timed(model: ListenModel, times: number) {
    if (!times) return;
    saveSpeed(model === "base" ? { base: times } : { v2: times });
    if (model === "base") void this.tryV2();
    // Slower here than it needs to be: back to Moonshine base.
    else if (times < V2_MIN) this.useBase();
  }

  private async tryV2() {
    if (this.v2Off || this.model === "v2" || !quickEnoughForV2(listenSpeed()) || !(await v2Here())) return;
    this.worker?.postMessage({ type: "load", model: "v2" });
  }

  private useBase() {
    this.v2Off = true;
    if (this.model === "v2") this.worker?.postMessage({ type: "load", model: "base" });
  }

  hear(pcm: ArrayBuffer, at: number) {
    if (!this.loaded) return;
    setHearing(true);
    for (const piece of this.pieces.push(pcm, at)) this.queue.push(piece);
    this.next();
  }

  private next() {
    // v2 falling behind the preacher: Moonshine base for the rest of the service.
    if (this.model === "v2" && this.queue.reduce((s, p) => s + p.audio.length / 16000, 0) > V2_BEHIND_S) this.useBase();
    if (this.busy || !this.worker) return;
    const piece = this.queue.shift();
    if (!piece) return;
    this.busy = true;
    const id = this.nextId++;
    this.sent.set(id, { ...piece, audio: new Float32Array(0), secs: piece.audio.length / 16000 });
    this.sentAt = performance.now();
    this.worker.postMessage({ type: "hear", id, audio: piece.audio }, [piece.audio.buffer]);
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
    this.pieces.drop();
    this.onHeard = null;
    setHearing(false);
  }
}
