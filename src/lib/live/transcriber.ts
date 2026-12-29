"use client";

import { QuietGate, SentClock } from "./quiet-gate";

// A live transcription socket that survives network blips. On an unexpected
// close it asks the backend for a new token and reconnects. Audio captured
// while the socket is down waits here. A short gap goes up first on the new
// socket. A long one doesn't: the live socket starts from what's being said
// now, and what was said meanwhile goes to a second, catch-up socket whose
// words are only kept for the service's record (onLate; onSettled, where this
// computer had heard the same moments itself), never acted on.
// Sending a long backlog first left the transcript minutes behind the
// preacher for the rest of the service (Hope Nation and another church,
// 2026-11-22: fine again only after a refresh). And a live socket that falls
// far behind anyway is swapped for a fresh one, its last words late too.

export type TranscriberStatus = "connecting" | "live" | "reconnecting" | "closed";

export interface TranscriberEvents {
  /**
   * Words heard so far in the current, unfinished stretch of speech.
   * `lagMs` is how far the text trails the audio we have sent: the time from
   * a word being spoken to it reaching us.
   */
  /** The line being said, so far; `offline`: read on this computer, to show only (no commands, no verses). */
  onPartial(text: string, lagMs: number, offline?: boolean): void;
  /** A stretch of speech the transcriber will not revise again. */
  /** `offline`: heard by this computer's own model while the connection was down (lib/live/local-listen.ts). */
  onFinal(text: string, lagMs: number, offline?: boolean): void;
  onStatus(status: TranscriberStatus, detail?: string): void;
  /**
   * Words from earlier, transcribed after the fact (said while the
   * connection was down, or by a socket that fell behind): for the record
   * only. `spokenAt` is about when they were said (ms since 1970).
   */
  onLate?(text: string, spokenAt: number, offline?: boolean): void;
  /**
   * What this computer heard between `from` and `to` is settled: `lines` are
   * the same moments heard again by the online transcriber, to keep instead;
   * null, they won't be, and its own words stand.
   */
  onSettled?(from: number, to: number, lines: { text: string; at: number }[] | null): void;
}

interface SessionInfo {
  url: string;
  protocols: string[];
  sampleRate: number;
}

/**
 * Something that can transcribe on this computer while the connection is
 * down (lib/live/local-listen.ts). Its words count as heard live: verses are
 * found in them, and they're the record of the gap.
 */
export interface LocalEars {
  readonly ready: boolean;
  /** Audio said while the connection is down (`at`: when, ms since 1970). */
  hear(pcm: ArrayBuffer, at: number): void;
  /**
   * The connection is back: what it has gathered is heard now, except the
   * last `tailBytes` (the moment being spoken), which the connection takes.
   */
  stopHearing(tailBytes: number): void;
  /** Words heard, and when the speech they're from began and ended (ms since 1970). */
  onHeard: ((text: string, from: number, to: number) => void) | null;
  /** The line being said now, as far as it's been read (provisional, to show). */
  onPartial?: ((text: string) => void) | null;
  /** Gets ready (when listening starts) and lets go (when it ends). */
  start?(): void;
  stop?(): void;
}

/** What the session is for: sermons get Bible book names as hints, worship gets the setlist's words. */
export interface SessionRequest {
  mode?: "sermon" | "worship";
  /** Words and short phrases the transcriber should expect. */
  keyterms?: string[];
}

/** A session request that hasn't answered by now is given up and tried again. */
const SESSION_TIMEOUT_MS = 10_000;
/** A socket that hasn't opened by now is dropped and another tried: on a bad line one can hang for minutes. */
export const OPEN_TIMEOUT_MS = 8_000;
/**
 * Not live, and no try to connect for this long: the retries have stalled,
 * and a new one is started. At New Heritage (2026-12-09) a socket swapped out
 * for falling behind was never followed by a live one: 49 minutes heard only
 * on the computer, every named verse held as a card, with the internet up.
 */
export const STALLED_MS = 30_000;
/**
 * While audio is being sent, the transcriber answers about every second,
 * words or not. Nothing for this long means the socket is dead though it
 * still looks open (the venue's internet dropped without closing it): it's
 * replaced, and audio from then on waits in the backlog for the new one.
 */
export const SILENT_SOCKET_MS = 15_000;
/** Nothing sent for this long: "KeepAlive", well inside Deepgram's 10 s. */
const KEEP_ALIVE_MS = 3_500;
/**
 * Sockets refused in a row before the extra hints are left off
 * (Transcriber.plain). Three until December 2026: about 7 seconds unheard.
 */
export const REFUSED_BEFORE_PLAIN = 2;

async function fetchSession(request: SessionRequest): Promise<SessionInfo> {
  const res = await fetch("/api/transcription/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(SESSION_TIMEOUT_MS) : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Transcription session failed (${res.status})`);
  return body as SessionInfo;
}

/**
 * How much audio to hold while the socket is down: 16-bit mono at 16 kHz,
 * ten minutes (about 19 MB). What was said meanwhile is transcribed once the
 * connection is back, in place of what this computer made of it (it does
 * well with a clear preacher, but over singing it repeats itself and makes
 * words up: Sons of God is Zion, 2026-12-13, 62 of its 174 lines).
 */
export const BACKLOG_MAX_BYTES = 600 * 16000 * 2;
/** Of what's held, this computer's own model starts from no further back than this, or it would never catch up. */
export const HEAR_FROM_S = 120;
/** The connection is given this long to settle before what it missed goes up. */
export const CATCH_UP_AFTER_MS = 4_000;
/** What was missed goes up this many times faster than it was said: the live words come first on a church's line. */
export const CATCH_UP_SPEED = 2;
/** The live transcript trailing by this much, or this many bytes still waiting to go: the catch-up waits. */
const CATCH_UP_YIELD_MS = 3_000;
const CATCH_UP_MAX_WAITING = 64_000;
/** A stretch is tried this many times. */
const CATCH_UP_TRIES = 3;
const CATCH_UP_TICK_MS = 250;
/** In a gap longer than what's held, how often the lines too old to be heard again are said to be so. */
const LOST_TOLD_EVERY_MS = 30_000;
/** A gap this short goes up first on the live socket (a few seconds behind, briefly). */
export const INLINE_BACKLOG_S = 5;
/** Of a longer gap, this much (the words being said right now) still goes first on the live socket. */
export const INLINE_TAIL_S = 2;
/** The live transcript this far behind the audio, twice running, and its socket is swapped for a fresh one. */
export const FALLEN_BEHIND_MS = 8000;
/** With the connection back, words heard on this computer still count as live only if said within this long. */
export const FRESH_AFTER_BACK_MS = 4000;

interface DeepgramResult {
  type: string;
  is_final?: boolean;
  /** Seconds into this connection's audio where the result starts, and its length. */
  start?: number;
  duration?: number;
  channel?: { alternatives: { transcript: string }[] };
}

/** A stretch said while the connection was down, to be transcribed now it's back; `heardHere`: this computer has its own words for it. */
interface Missed {
  chunks: { pcm: ArrayBuffer; at: number }[];
  bytes: number;
  heardHere: boolean;
  tries: number;
}

/** Sockets whose words are late: a catch-up, or a live one swapped out for falling behind. */
const late = new WeakSet<WebSocket>();

export class Transcriber {
  private ws: WebSocket | null = null;
  private closing = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAlive: ReturnType<typeof setInterval> | null = null;
  private lastSend = 0;
  private lastKeep = 0;
  /** When the transcriber last answered on the current socket. */
  private lastHeard = 0;
  private openTimer: ReturnType<typeof setTimeout> | null = null;
  /** When connect() was last started, and the watchdog that notices it stopped being tried (STALLED_MS). */
  private triedAt = 0;
  /** A socket has opened since start(): from then on a failed try is always tried again. */
  private everOpened = false;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  /**
   * Why the connection is down, as plainly as can be told, for the listening
   * gap it makes (listening_gaps.detail): the computer offline, the session
   * refused and what our server said, or the socket failing. The latest
   * reason, with how many tries so far.
   */
  private why = "";
  private tries = 0;
  /**
   * Sockets in a row closed before they opened: refused at the door. After a
   * few, this service's extra hints are left off (a hint the transcriber
   * won't take refuses every try alike), until the hints next change.
   */
  private refused = 0;
  private plain = false;
  /** Bytes of audio sent, for usage tracking. */
  bytesSent = 0;
  /** Bytes sent on the current connection; Deepgram's timestamps restart with each one. */
  private connBytes = 0;
  /** Audio captured while no socket was open, oldest first, with when it was captured. */
  private backlog: { pcm: ArrayBuffer; at: number }[] = [];
  /** How far the live transcript trailed the audio at its last answer, and how many checks in a row it was too far. */
  private lag = 0;
  private behind = 0;
  /** This gap's audio is being transcribed here (decided when the gap starts: the model ready then or not). */
  private hearingHere: boolean | null = null;
  /** When this connection's audio started (ms since 1970): its timestamps count from here. */
  private connStart = 0;
  private backlogBytes = 0;
  /** What was missed, oldest first, and the stretch being transcribed now. */
  private missed: Missed[] = [];
  private catching: { stop(): void } | null = null;
  private catchTimer: ReturnType<typeof setTimeout> | null = null;
  /** Heard here in this gap, and said before this: too long ago to be heard again, and said so (onSettled). */
  private lostTold = 0;
  sampleRate = 16000;
  /** Near-silent audio isn't sent (lib/live/quiet-gate.ts). */
  private gate = new QuietGate();
  /** When the current connection's sent audio was said, silence left out. */
  private clock = new SentClock();

  constructor(
    private ev: TranscriberEvents,
    private request: SessionRequest = {},
    private local?: LocalEars,
  ) {
    if (local)
      local.onHeard = (text, from, to) => {
        if (this.closing) return;
        // With the connection back, the live transcript is what's being said
        // now: words heard here that are older than a moment (it was behind)
        // go to the record only.
        if (!this.hearingHere && Date.now() - to > FRESH_AFTER_BACK_MS) this.ev.onLate?.(text, from, true);
        else {
          // The provisional words give way to the finished line.
          if (this.hearingHere) this.ev.onPartial("", 0, true);
          this.ev.onFinal(text, Math.max(0, Date.now() - to), true);
        }
      };
    // The line being said, read here while the connection's down: shown as it comes, nothing acted on.
    if (local)
      local.onPartial = (text) => {
        if (!this.closing && this.hearingHere) this.ev.onPartial(text, 0, true);
      };
  }

  /**
   * The computer says it's offline: the socket can't be heard any more, so
   * it's given up now rather than after SILENT_SOCKET_MS of speech sent into
   * it and lost. What's said from now waits in the backlog (and is heard here).
   */
  private wentOffline = () => {
    const ws = this.ws;
    if (!ws || this.closing) return;
    this.failed("the computer was offline");
    this.abandon(ws, "lost the network");
  };

  async start(): Promise<void> {
    this.closing = false;
    this.everOpened = false;
    if (typeof window !== "undefined") window.addEventListener("offline", this.wentOffline);
    this.local?.start?.();
    this.ev.onStatus("connecting");
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      if (this.closing || this.ws?.readyState === WebSocket.OPEN || Date.now() - this.triedAt < STALLED_MS) return;
      console.warn("Transcription retries stalled - connecting again");
      if (this.retryTimer) clearTimeout(this.retryTimer);
      const ws = this.ws;
      this.ws = null;
      try {
        ws?.close();
      } catch {}
      this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : "the connection wasn't retried");
      this.ev.onStatus("reconnecting", this.downBecause);
      void this.connect();
    }, 5_000);
    try {
      await this.connect();
    } catch (e) {
      // Refused at the very start: nothing to watch over.
      clearInterval(this.watchdog);
      this.watchdog = null;
      throw e;
    }
  }

  private async connect(): Promise<void> {
    this.triedAt = Date.now();
    let info: SessionInfo;
    try {
      info = await fetchSession(this.plain ? { ...this.request, keyterms: [] } : this.request);
    } catch (e) {
      // No internet at all when listening starts: with this computer able to
      // listen for itself, it starts anyway and the connection is tried again
      // meanwhile. Any other refusal (the plan, the server) stops it here.
      const offline = (typeof navigator !== "undefined" && navigator.onLine === false) || e instanceof TypeError;
      // Only when listening is first starting: later (a socket swapped for falling behind, at
      // New Heritage, 2026-12-09) a slow answer gave up for good, and 49 minutes went unheard.
      if (!this.everOpened && this.attempt === 0 && !this.ws && !(offline && this.local)) {
        this.ev.onStatus("closed", (e as Error).message);
        throw e;
      }
      this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : `the transcription session failed: ${(e as Error).message}`);
      this.scheduleRetry();
      return;
    }
    if (this.closing) return;
    this.sampleRate = info.sampleRate;

    const ws = new WebSocket(info.url, info.protocols);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    if (this.openTimer) clearTimeout(this.openTimer);
    this.openTimer = setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : "the transcription service didn't answer");
        this.abandon(ws, "didn't open");
      }
    }, OPEN_TIMEOUT_MS);

    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.everOpened = true;
      this.refused = 0;
      this.attempt = 0;
      this.why = "";
      this.tries = 0;
      this.connBytes = 0;
      this.lag = 0;
      this.behind = 0;
      this.lastHeard = Date.now();
      // What was said while the socket was down: a short gap goes first, in
      // order. Of a long one only the last moments do (the live socket picks
      // up from now); the rest is transcribed on the side, for the record.
      const held = this.backlog;
      this.backlog = [];
      this.backlogBytes = 0;
      const bytesPerS = 2 * this.sampleRate;
      const total = held.reduce((n, c) => n + c.pcm.byteLength, 0);
      let inline = held;
      if (this.hearingHere) {
        // Heard on this computer meanwhile: the connection takes up from the
        // moment being spoken (the last INLINE_TAIL_S), so its words are the
        // ones said now; this computer finishes everything before that, and
        // the online transcriber then hears it again, for the record.
        let tail = 0;
        let cut = held.length;
        while (cut > 0 && tail < INLINE_TAIL_S * bytesPerS) tail += held[--cut].pcm.byteLength;
        inline = held.slice(cut);
        this.local!.stopHearing(tail);
        this.miss(held.slice(0, cut), true);
      } else if (total > INLINE_BACKLOG_S * bytesPerS) {
        let tail = 0;
        let cut = held.length;
        while (cut > 0 && tail < INLINE_TAIL_S * bytesPerS) tail += held[--cut].pcm.byteLength;
        inline = held.slice(cut);
        this.miss(held.slice(0, cut), false);
      }
      this.hearingHere = null;
      this.connStart = inline[0]?.at ?? Date.now();
      this.gate.reset();
      clock = this.clock = new SentClock();
      clock.start(this.connStart);
      for (const c of inline) this.push(ws, c.pcm, c.at);
      // Deepgram closes a socket that hears nothing for about 10 s. When no
      // audio is flowing (waiting for a click, a dropped desk feed), keep it
      // open so speech is picked up the moment audio returns.
      if (this.keepAlive) clearInterval(this.keepAlive);
      this.keepAlive = setInterval(() => {
        const now = Date.now();
        this.stayOpen(ws);
        if (now - this.lastSend > 4000) return;
        // Answering, but far behind what's being said: a fresh socket, from now.
        if (this.lag > FALLEN_BEHIND_MS && ++this.behind >= 2) this.retire(ws);
        // Audio going out and nothing coming back: the socket is dead.
        else if (now - this.lastHeard > SILENT_SOCKET_MS) {
          this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : "the transcription service stopped answering");
          this.abandon(ws, "went silent");
        }
      }, 4000);
      this.ev.onStatus("live");
      this.catchUpSoon();
    };
    let clock = this.clock;
    ws.onmessage = (m) => {
      if (typeof m.data !== "string") return;
      let msg: DeepgramResult;
      try {
        msg = JSON.parse(m.data);
      } catch {
        return;
      }
      if (msg.type !== "Results") return;
      const text = msg.channel?.alternatives?.[0]?.transcript ?? "";
      // A socket swapped out for falling behind: its last words are late, for the record only.
      if (late.has(ws)) {
        if (msg.is_final && text.trim()) this.ev.onLate?.(text.trim(), clock.at(msg.start ?? 0));
        return;
      }
      this.lastHeard = Date.now();
      const heardTo = (msg.start ?? 0) + (msg.duration ?? 0);
      const lagMs = Math.max(0, Math.round((this.connBytes / 2 / this.sampleRate - heardTo) * 1000));
      this.lag = lagMs;
      if (lagMs <= FALLEN_BEHIND_MS) this.behind = 0;
      if (msg.is_final) {
        this.ev.onPartial("", lagMs);
        if (text.trim()) this.ev.onFinal(text.trim(), lagMs);
      } else {
        this.ev.onPartial(text, lagMs);
      }
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      // This socket's keep-alive goes with it; the next socket starts its own.
      if (this.keepAlive) clearInterval(this.keepAlive);
      this.keepAlive = null;
      if (this.closing) {
        this.ev.onStatus("closed");
        return;
      }
      console.warn("Transcription socket closed", e.code, e.reason);
      if (!opened && ++this.refused >= REFUSED_BEFORE_PLAIN && !this.plain && this.request.keyterms?.length) {
        console.warn("Transcription refused", this.refused, "times - trying without the extra hints");
        this.plain = true;
      }
      // 1006: closed without a word, most often the network; 1008/1011 and the 4xxx codes come from the service.
      this.failed(
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "the computer was offline"
          : `the transcription connection closed (${e.code}${e.reason ? ` ${e.reason.slice(0, 80)}` : ""})`,
      );
      this.scheduleRetry();
    };
    ws.onerror = () => {
      // onclose follows and handles the retry.
    };
  }

  /**
   * New hints for the transcriber (a playlist chosen mid-worship): they go
   * in the socket's address, so the socket is opened again. Audio captured
   * meanwhile waits in the backlog; nothing is lost.
   */
  async update(request: SessionRequest): Promise<void> {
    // The same hints as now (a song opened that's in the playlist already): nothing to open again for.
    if (JSON.stringify(request) === JSON.stringify(this.request)) return;
    this.request = request;
    this.plain = false;
    this.refused = 0;
    if (this.closing || !this.ws) return;
    const old = this.ws;
    this.ws = null;
    if (this.keepAlive) clearInterval(this.keepAlive);
    this.keepAlive = null;
    // Its last words first, then it goes; its onclose sees it's been replaced.
    if (old.readyState === WebSocket.OPEN) old.send(JSON.stringify({ type: "CloseStream" }));
    old.close();
    this.ev.onStatus("reconnecting");
    await this.connect();
  }

  /**
   * A live socket that fell far behind: it's asked for its last words (kept
   * for the record, as late) and a fresh one picks up from now.
   */
  private retire(ws: WebSocket) {
    if (this.ws !== ws || this.closing) return;
    console.warn("Transcription fell behind by", this.lag, "ms - starting afresh");
    late.add(ws);
    this.ws = null;
    if (this.keepAlive) clearInterval(this.keepAlive);
    this.keepAlive = null;
    try {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "CloseStream" }));
      setTimeout(() => ws.close(), 15_000);
    } catch {}
    this.ev.onStatus("reconnecting", "the transcript fell behind");
    void this.connect();
  }

  /** A stretch to transcribe now the connection's back: ten minutes of them at most, the oldest let go first. */
  private miss(chunks: { pcm: ArrayBuffer; at: number }[], heardHere: boolean) {
    if (!chunks.length) return;
    this.missed.push({ chunks, bytes: chunks.reduce((n, c) => n + c.pcm.byteLength, 0), heardHere, tries: 0 });
    while (this.missed.length > 1 && this.missed.reduce((n, m) => n + m.bytes, 0) > BACKLOG_MAX_BYTES) this.letGo(this.missed[0], null);
  }

  /** Done with a stretch: heard again (`lines`), or not to be. */
  private letGo(m: Missed, lines: { text: string; at: number }[] | null) {
    this.missed = this.missed.filter((x) => x !== m);
    if (m.heardHere) {
      const last = m.chunks[m.chunks.length - 1];
      this.ev.onSettled?.(m.chunks[0].at, last.at + (last.pcm.byteLength / 2 / this.sampleRate) * 1000, lines);
    } else for (const l of lines ?? []) this.ev.onLate?.(l.text, l.at);
  }

  private catchUpSoon(after = CATCH_UP_AFTER_MS) {
    if (this.catchTimer) clearTimeout(this.catchTimer);
    this.catchTimer = setTimeout(() => void this.catchUp(), after);
  }

  /**
   * What was said while the connection was down, beyond the last moments:
   * transcribed on a socket of its own, its words late (for the record),
   * while the live socket carries on from now and comes first: this one
   * sends a little at a time, and waits whenever the line is busy or the
   * live words trail. Cut off, the stretch is tried again; failing for good
   * loses only the better record of it, never the live transcript.
   */
  private async catchUp() {
    const m = this.missed[0];
    if (!m || this.catching || this.closing || this.ws?.readyState !== WebSocket.OPEN) return;
    let stopped = false;
    let ws: WebSocket | null = null;
    let tick: ReturnType<typeof setInterval> | null = null;
    let lines: { text: string; at: number }[] = [];
    let sent = false;
    const over = (ok: boolean) => {
      if (stopped) return;
      stopped = true;
      this.catching = null;
      if (tick) clearInterval(tick);
      try {
        ws?.close();
      } catch {}
      if (this.closing || !this.missed.includes(m)) return;
      // Nothing heard in it at all: this computer's own words, if any, stand.
      if (ok) this.letGo(m, lines.length ? lines : null);
      else if (m.tries >= CATCH_UP_TRIES) this.letGo(m, m.heardHere ? null : lines);
      if (this.missed.length) this.catchUpSoon(ok ? 0 : CATCH_UP_AFTER_MS * 2);
    };
    this.catching = { stop: () => over(false) };
    m.tries += 1;
    let info: SessionInfo;
    try {
      info = await fetchSession(this.plain ? { ...this.request, keyterms: [] } : this.request);
    } catch {
      return over(false);
    }
    if (stopped || this.closing) return over(false);
    ws = new WebSocket(info.url, info.protocols);
    ws.binaryType = "arraybuffer";
    late.add(ws);
    const side = ws;
    const bytesPerS = 2 * this.sampleRate;
    const giveUpAt = Date.now() + 60_000 + (m.bytes / bytesPerS) * 2000;
    const gate = new QuietGate(this.sampleRate);
    const clock = new SentClock();
    clock.start(m.chunks[0].at);
    let next = 0;
    let bytes = 0;
    let room = 0;
    let lastSend = 0;
    side.onopen = () => {
      lines = [];
      lastSend = Date.now();
    };
    tick = setInterval(() => {
      if (Date.now() > giveUpAt || this.ws?.readyState !== WebSocket.OPEN) return over(false);
      if (side.readyState !== WebSocket.OPEN || sent) return;
      if (this.lag > CATCH_UP_YIELD_MS || (side.bufferedAmount ?? 0) > CATCH_UP_MAX_WAITING) {
        if (Date.now() - lastSend > 4000) {
          side.send(JSON.stringify({ type: "KeepAlive" }));
          lastSend = Date.now();
        }
        return;
      }
      // What a long chunk took over its share comes off the next.
      room = Math.min(0, room) + (CATCH_UP_TICK_MS / 1000) * CATCH_UP_SPEED * bytesPerS;
      while (room > 0 && next < m.chunks.length) {
        const c = m.chunks[next++];
        // Silence isn't sent (paid by the minute), as live (lib/live/quiet-gate.ts).
        for (const g of gate.take(c.pcm, c.at)) {
          clock.resume(bytes / bytesPerS, g.at);
          side.send(g.pcm);
          bytes += g.pcm.byteLength;
          room -= g.pcm.byteLength;
          lastSend = Date.now();
        }
      }
      if (next >= m.chunks.length) {
        sent = true;
        side.send(JSON.stringify({ type: "CloseStream" }));
      }
    }, CATCH_UP_TICK_MS);
    side.onmessage = (e) => {
      if (typeof e.data !== "string") return;
      try {
        const msg = JSON.parse(e.data) as DeepgramResult;
        const text = msg.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
        if (msg.type === "Results" && msg.is_final && text) lines.push({ text, at: clock.at(msg.start ?? 0) });
        // Its last message, once it has answered for everything sent.
        else if (msg.type === "Metadata" && sent) over(true);
      } catch {}
    };
    // Closed before that: cut off, unless it says it ended well.
    side.onclose = (e) => over(sent && e.code === 1000);
    side.onerror = () => {};
  }

  /** Gives up on a socket that never opened or stopped answering, and connects again. */
  private abandon(ws: WebSocket, why: string) {
    if (this.ws !== ws || this.closing) return;
    console.warn("Transcription socket", why, "- reconnecting");
    this.ws = null;
    if (this.keepAlive) clearInterval(this.keepAlive);
    this.keepAlive = null;
    try {
      ws.close();
    } catch {}
    this.scheduleRetry();
  }

  /** Notes why the latest try failed. */
  private failed(why: string) {
    this.why = why;
    this.tries += 1;
  }

  /** Why the connection is down now, with how many tries ("" when it isn't). */
  get downBecause(): string {
    return this.why ? `${this.why}${this.tries > 1 ? ` (${this.tries} tries)` : ""}${this.plain ? " (extra hints left off)" : ""}` : "";
  }

  private scheduleRetry() {
    if (this.closing) return;
    this.ev.onStatus("reconnecting", this.downBecause);
    const delay = Math.min(500 * 2 ** this.attempt, 5000);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => void this.connect(), delay);
  }

  send(pcm: ArrayBuffer) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      const at = Date.now() - (pcm.byteLength / 2 / this.sampleRate) * 1000;
      for (const c of this.gate.take(pcm, at)) this.push(this.ws, c.pcm, c.at);
      this.stayOpen(this.ws);
      return;
    }
    if (this.closing) return;
    // No socket yet, or reconnecting: hold it. Past the limit the oldest
    // audio goes, so a long outage can't fill memory or flood the socket.
    const at = Date.now() - (pcm.byteLength / 2 / this.sampleRate) * 1000;
    this.backlog.push({ pcm, at });
    this.backlogBytes += pcm.byteLength;
    while (this.backlogBytes > BACKLOG_MAX_BYTES && this.backlog.length) {
      this.backlogBytes -= this.backlog.shift()!.pcm.byteLength;
    }
    // Gone before it could be heard again: this computer's own words for it stand.
    // (From this gap's own start: an earlier one may still be waiting its turn.)
    if (this.hearingHere && this.backlog[0].at - this.lostTold > LOST_TOLD_EVERY_MS) {
      this.ev.onSettled?.(this.lostTold, this.backlog[0].at - 1, null);
      this.lostTold = this.backlog[0].at;
    }
    // And transcribe it here meanwhile, when this computer can. Ready only
    // partway through the gap (the model was still loading when the internet
    // went): it starts with what's been held so far, so nothing is skipped.
    if (this.hearingHere) this.local!.hear(pcm, at);
    else if (this.local?.ready) {
      this.hearingHere = true;
      this.lostTold = this.backlog[0].at;
      for (const c of this.backlog) if (at - c.at < HEAR_FROM_S * 1000) this.local.hear(c.pcm, c.at);
    }
  }

  /** How much audio is waiting for the socket, in seconds. */
  get backlogSeconds(): number {
    return this.backlogBytes / 2 / this.sampleRate;
  }

  /**
   * "Still here" while there's nothing to send, every few seconds. Asked from
   * the timer, and as quiet sound comes in: the timer alone could leave it 8 s
   * after the last sound, more in a tab the browser slows down, and Deepgram
   * closed the socket twice in a quiet spell (New Heritage BC, 2026-12-27).
   */
  private stayOpen(ws: WebSocket) {
    const now = Date.now();
    if (ws.readyState !== WebSocket.OPEN || now - Math.max(this.lastSend, this.lastKeep) < KEEP_ALIVE_MS) return;
    ws.send(JSON.stringify({ type: "KeepAlive" }));
    this.lastKeep = now;
  }

  private push(ws: WebSocket, pcm: ArrayBuffer, at: number) {
    this.clock.resume(this.connBytes / 2 / this.sampleRate, at);
    // Sending again after a quiet stretch: the transcriber had nothing to answer meanwhile.
    if (Date.now() - this.lastSend > 4000) this.lastHeard = Date.now();
    ws.send(pcm);
    this.lastSend = Date.now();
    this.bytesSent += pcm.byteLength;
    this.connBytes += pcm.byteLength;
  }

  /** Seconds of audio sent so far (16-bit mono). */
  get audioSeconds(): number {
    return this.bytesSent / 2 / this.sampleRate;
  }

  /** Whether this computer is transcribing for itself now (the connection is down). */
  get listeningHere(): boolean {
    return this.hearingHere === true;
  }

  stop() {
    this.closing = true;
    if (typeof window !== "undefined") window.removeEventListener("offline", this.wentOffline);
    this.local?.stop?.();
    this.hearingHere = null;
    this.backlog = [];
    this.backlogBytes = 0;
    this.catching?.stop();
    if (this.catchTimer) clearTimeout(this.catchTimer);
    this.missed = [];
    // Whatever hasn't been heard again by now won't be.
    this.ev.onSettled?.(0, Infinity, null);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.openTimer) clearTimeout(this.openTimer);
    if (this.keepAlive) clearInterval(this.keepAlive);
    if (this.watchdog) clearInterval(this.watchdog);
    const ws = this.ws;
    if (ws?.readyState === WebSocket.OPEN) {
      // Ask for the last words, then close.
      ws.send(JSON.stringify({ type: "CloseStream" }));
      setTimeout(() => ws.close(), 1500);
    } else {
      ws?.close();
      this.ev.onStatus("closed");
    }
  }
}
