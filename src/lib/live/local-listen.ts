"use client";

// Listening with no internet: while the transcription connection is down,
// the sermon is transcribed on this computer by a small open speech model
// (Moonshine base, MIT licence, public/listen-offline), so verses are still
// found and the record still has the words. Tested on a recorded sermon
// (2026-11-25): about 8% of words different from the online transcript, every
// Bible reference caught, a minute of speech in about 9 seconds on one core.
// Not as good as the online transcriber, so it only fills the gaps.
//
// The speech is cut at pauses into pieces of a few seconds, transcribed in a
// worker one at a time; each piece's words arrive as a finished line. The
// files (about 80 MB) are fetched when the consoles open (lib/offline-kit.ts) and kept in
// this browser.

import type { LocalEars } from "./transcriber";

/** Speech cut out for the model, with when it was said (ms since 1970). */
export interface Piece {
  audio: Float32Array;
  from: number;
  to: number;
}

/** A piece is cut at the first pause after this much speech... */
export const MIN_PIECE_S = 2;
/** ...or here, pause or not (the model is best on short pieces). */
export const MAX_PIECE_S = 10;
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
  private parts: Float32Array[] = [];
  private length = 0;
  private from = 0;
  private quietFor = 0;
  private loud = 0;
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
    if (!this.length) this.from = at;
    this.parts.push(f);
    this.length += f.length;
    this.peak = Math.max(rms, this.peak * 0.97);
    // Quiet for the room, and well below the speech just before (so a line that
    // started the listening, when the floor is still the speech, isn't all "pause").
    const quiet = rms < Math.max(this.floor * 2.5, 0.002) && rms < this.peak * 0.25;
    this.quietFor = quiet ? this.quietFor + f.length : 0;
    this.loud = Math.max(this.loud, rms);
    const seconds = this.length / this.sampleRate;
    if ((seconds >= MIN_PIECE_S && this.quietFor >= PAUSE_S * this.sampleRate) || seconds >= MAX_PIECE_S) {
      const piece = this.take();
      return piece ? [piece] : [];
    }
    return [];
  }

  /** The piece so far, if anything was said in it; it starts afresh. */
  private take(): Piece | null {
    const audio = new Float32Array(this.length);
    let o = 0;
    for (const p of this.parts) {
      audio.set(p, o);
      o += p.length;
    }
    const said = this.loud >= SILENT_RMS;
    const from = this.from;
    const to = from + (this.length / this.sampleRate) * 1000;
    this.drop();
    return said ? { audio, from, to } : null;
  }

  /**
   * The connection is back: what's gathered becomes a piece now, less its
   * last `tailSamples` (the moment being spoken, which the connection takes).
   */
  finish(tailSamples: number): Piece | null {
    const keep = this.length - tailSamples;
    if (keep < this.sampleRate * 0.3) {
      this.drop();
      return null;
    }
    const piece = this.take();
    if (!piece) return null;
    const audio = piece.audio.slice(0, keep);
    return { audio, from: piece.from, to: piece.from + (keep / this.sampleRate) * 1000 };
  }

  /** Bytes (16-bit) held that aren't in a piece yet. */
  get pendingBytes(): number {
    return this.length * 2;
  }

  drop() {
    this.parts = [];
    this.length = 0;
    this.quietFor = 0;
    this.loud = 0;
  }
}

type Reply = { type: "ready" } | { type: "failed"; error: string } | { type: "heard"; id: number; text: string };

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
export class LocalListener implements LocalEars {
  private worker: Worker | null = null;
  private loaded = false;
  private pieces = new Pieces();
  private nextId = 1;
  /** Pieces waiting for the model, oldest first; one is with it at a time. */
  private queue: Piece[] = [];
  private busy = false;
  private sent = new Map<number, Piece>();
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
      if (msg.type === "ready") this.loaded = true;
      else if (msg.type === "failed") {
        console.warn("Offline listening unavailable:", msg.error);
        this.worker?.terminate();
        this.worker = null;
      } else if (msg.type === "heard") {
        const piece = this.sent.get(msg.id);
        this.sent.delete(msg.id);
        this.busy = false;
        if (piece && msg.text) this.onHeard?.(msg.text, piece.from, piece.to);
        this.next();
      }
    };
    this.worker.postMessage({ type: "load" });
  }

  hear(pcm: ArrayBuffer, at: number) {
    if (!this.loaded) return;
    setHearing(true);
    for (const piece of this.pieces.push(pcm, at)) this.queue.push(piece);
    this.next();
  }

  private next() {
    if (this.busy || !this.worker) return;
    const piece = this.queue.shift();
    if (!piece) return;
    this.busy = true;
    const id = this.nextId++;
    this.sent.set(id, { ...piece, audio: new Float32Array(0) });
    this.worker.postMessage({ type: "hear", id, audio: piece.audio }, [piece.audio.buffer]);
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
