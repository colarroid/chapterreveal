"use client";

import { QuietGate, SentClock } from "./quiet-gate";

// A live transcription socket that survives network blips. On an unexpected
// close it asks the backend for a new token and reconnects. Audio captured
// while the socket is down waits here. A short gap goes up first on the new
// socket. A long one doesn't: the live socket starts from what's being said
// now, and what was said meanwhile goes to a second, catch-up socket whose
// words are only kept for the service's record (onLate), never acted on.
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
  onLate?(text: string, spokenAt: number): void;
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
/** Sockets refused in a row before the extra hints are left off (Transcriber.plain). */
export const REFUSED_BEFORE_PLAIN = 3;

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
 * two minutes (about 4 MB). Church internet drops for longer than half a
 * minute (Hope Nation, 2026-11-15: 37 seconds), and what was said meanwhile
 * still gets transcribed once it's back.
 */
export const BACKLOG_MAX_BYTES = 120 * 16000 * 2;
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

/** Sockets whose words are late: a catch-up, or a live one swapped out for falling behind. */
const late = new WeakSet<WebSocket>();

export class Transcriber {
  private ws: WebSocket | null = null;
  private closing = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAlive: ReturnType<typeof setInterval> | null = null;
  private lastSend = 0;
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
        if (!this.hearingHere && Date.now() - to > FRESH_AFTER_BACK_MS) this.ev.onLate?.(text, from);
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
        // ones said now; this computer finishes everything before that.
        let tail = 0;
        let cut = held.length;
        while (cut > 0 && tail < INLINE_TAIL_S * bytesPerS) tail += held[--cut].pcm.byteLength;
        inline = held.slice(cut);
        this.local!.stopHearing(tail);
      } else if (total > INLINE_BACKLOG_S * bytesPerS) {
        let tail = 0;
        let cut = held.length;
        while (cut > 0 && tail < INLINE_TAIL_S * bytesPerS) tail += held[--cut].pcm.byteLength;
        inline = held.slice(cut);
        void this.catchUp(held.slice(0, cut));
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
        if (ws.readyState === WebSocket.OPEN && now - this.lastSend > 4000) ws.send(JSON.stringify({ type: "KeepAlive" }));
        // Answering, but far behind what's being said: a fresh socket, from now.
        else if (this.lag > FALLEN_BEHIND_MS && ++this.behind >= 2) this.retire(ws);
        // Audio going out and nothing coming back: the socket is dead.
        else if (now - this.lastSend <= 4000 && now - this.lastHeard > SILENT_SOCKET_MS) {
          this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : "the transcription service stopped answering");
          this.abandon(ws, "went silent");
        }
      }, 4000);
      this.ev.onStatus("live");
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

  /**
   * What was said while the connection was down, beyond the last moments:
   * transcribed on a socket of its own, its words late (for the record),
   * while the live socket carries on from now. A failure here loses only
   * the record of those words, never the live transcript.
   */
  private async catchUp(chunks: { pcm: ArrayBuffer; at: number }[]) {
    if (!chunks.length || this.closing) return;
    let info: SessionInfo;
    try {
      info = await fetchSession(this.request);
    } catch {
      return;
    }
    const ws = new WebSocket(info.url, info.protocols);
    ws.binaryType = "arraybuffer";
    late.add(ws);
    const from = chunks[0].at;
    const give = setTimeout(() => ws.close(), 120_000);
    ws.onopen = () => {
      for (const c of chunks) ws.send(c.pcm);
      ws.send(JSON.stringify({ type: "CloseStream" }));
    };
    ws.onmessage = (m) => {
      if (typeof m.data !== "string") return;
      try {
        const msg = JSON.parse(m.data) as DeepgramResult;
        const text = msg.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
        if (msg.type === "Results" && msg.is_final && text) this.ev.onLate?.(text, from + (msg.start ?? 0) * 1000);
      } catch {}
    };
    ws.onclose = () => clearTimeout(give);
    ws.onerror = () => {};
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
    // And transcribe it here meanwhile, when this computer can. Ready only
    // partway through the gap (the model was still loading when the internet
    // went): it starts with what's been held so far, so nothing is skipped.
    if (this.hearingHere) this.local!.hear(pcm, at);
    else if (this.local?.ready) {
      this.hearingHere = true;
      for (const c of this.backlog) this.local.hear(c.pcm, c.at);
    }
  }

  /** How much audio is waiting for the socket, in seconds. */
  get backlogSeconds(): number {
    return this.backlogBytes / 2 / this.sampleRate;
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
