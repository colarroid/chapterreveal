// Transcription is paid by the minute of audio sent, silence included. A
// console left listening to a muted desk feed or an empty room paid for every
// minute of it until silence ended the service (10 minutes by default). So
// near-silent audio isn't sent: the socket is kept open with Deepgram's free
// KeepAlive meanwhile, and audio goes again the moment there's sound, with the
// half second before it, so the first word isn't clipped.
//
// "Near-silent" is below the level the console already calls silent (the
// "no sound" warning): a room's own hum, a hall with people in it, or soft
// speech are all above it and sent as before. After sound, two more seconds
// go, so the transcriber can tell a line has ended (endpointing 400 ms).

/** Below this (RMS of 16-bit audio, 0–1) a chunk is near-silent: under the console's silent level (0.003). */
export const GATE_RMS = 0.002;
/** Sound sent after the last loud chunk, so a line's end is heard as one. */
const HANG_MS = 2_000;
/** Of the silence before sound, this much goes with it. */
const PREROLL_MS = 500;

/** RMS of 16-bit mono PCM, 0–1. */
export function rmsOf(pcm: ArrayBuffer): number {
  const s = new Int16Array(pcm);
  if (!s.length) return 0;
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i];
  return Math.sqrt(sum / s.length) / 32768;
}

/** Decides which chunks of audio are sent. */
export class QuietGate {
  /** Sound until then: chunks go. */
  private openUntil = 0;
  /** The last silence held back, for the preroll. */
  private held: { pcm: ArrayBuffer; at: number; ms: number }[] = [];
  private heldMs = 0;

  constructor(private sampleRate = 16000) {}

  /**
   * The chunks to send now for this one, captured at `at` (ms): none while
   * it's near-silent; with sound, the preroll and it.
   */
  take(pcm: ArrayBuffer, at: number): { pcm: ArrayBuffer; at: number }[] {
    const ms = (pcm.byteLength / 2 / this.sampleRate) * 1000;
    if (rmsOf(pcm) >= GATE_RMS) {
      this.openUntil = at + ms + HANG_MS;
      const out = [...this.held.map(({ pcm, at }) => ({ pcm, at })), { pcm, at }];
      this.held = [];
      this.heldMs = 0;
      return out;
    }
    if (at < this.openUntil) return [{ pcm, at }];
    this.held.push({ pcm, at, ms });
    this.heldMs += ms;
    while (this.held.length > 1 && this.heldMs - this.held[0].ms >= PREROLL_MS) this.heldMs -= this.held.shift()!.ms;
    return [];
  }

  /** Sending again from scratch (a new connection): the next chunk decides afresh. */
  reset() {
    this.openUntil = 0;
    this.held = [];
    this.heldMs = 0;
  }
}

/**
 * Where a moment of the audio sent on a connection was said: with silence
 * left out, the sent audio's seconds no longer run with the clock. Marks
 * where each stretch of sent audio started.
 */
export class SentClock {
  private marks: { sent: number; at: number }[] = [];

  /** A connection starts: its first audio was captured at `at`. */
  start(at: number) {
    this.marks = [{ sent: 0, at }];
  }

  /** Audio sent after a gap: `sent` seconds were already sent, and this was captured at `at`. */
  resume(sent: number, at: number) {
    const last = this.marks[this.marks.length - 1];
    if (last && Math.abs(last.at + (sent - last.sent) * 1000 - at) < 50) return;
    this.marks.push({ sent, at });
  }

  /** When the audio `sec` seconds into what was sent was captured (ms since 1970). */
  at(sec: number): number {
    let m = this.marks[0] ?? { sent: 0, at: 0 };
    for (const x of this.marks) if (x.sent <= sec) m = x;
    return m.at + (sec - m.sent) * 1000;
  }
}
