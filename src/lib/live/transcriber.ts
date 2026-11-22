"use client";

// A live transcription socket that survives network blips. On an unexpected
// close it asks the backend for a new token and reconnects. Audio captured
// while the socket is down waits here and goes up as soon as it's back (the
// transcriber takes audio faster than real time), so a dropped connection
// delays a few seconds of transcript rather than losing them.

export type TranscriberStatus = "connecting" | "live" | "reconnecting" | "closed";

export interface TranscriberEvents {
  /**
   * Words heard so far in the current, unfinished stretch of speech.
   * `lagMs` is how far the text trails the audio we have sent: the time from
   * a word being spoken to it reaching us.
   */
  onPartial(text: string, lagMs: number): void;
  /** A stretch of speech the transcriber will not revise again. */
  onFinal(text: string, lagMs: number): void;
  onStatus(status: TranscriberStatus, detail?: string): void;
}

interface SessionInfo {
  url: string;
  protocols: string[];
  sampleRate: number;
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
 * While audio is being sent, the transcriber answers about every second,
 * words or not. Nothing for this long means the socket is dead though it
 * still looks open (the venue's internet dropped without closing it): it's
 * replaced, and audio from then on waits in the backlog for the new one.
 */
export const SILENT_SOCKET_MS = 15_000;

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

interface DeepgramResult {
  type: string;
  is_final?: boolean;
  /** Seconds into this connection's audio where the result starts, and its length. */
  start?: number;
  duration?: number;
  channel?: { alternatives: { transcript: string }[] };
}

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
  /**
   * Why the connection is down, as plainly as can be told, for the listening
   * gap it makes (listening_gaps.detail): the computer offline, the session
   * refused and what our server said, or the socket failing. The latest
   * reason, with how many tries so far.
   */
  private why = "";
  private tries = 0;
  /** Bytes of audio sent, for usage tracking. */
  bytesSent = 0;
  /** Bytes sent on the current connection; Deepgram's timestamps restart with each one. */
  private connBytes = 0;
  /** Audio captured while no socket was open, oldest first. */
  private backlog: ArrayBuffer[] = [];
  private backlogBytes = 0;
  sampleRate = 16000;

  constructor(
    private ev: TranscriberEvents,
    private request: SessionRequest = {},
  ) {}

  async start(): Promise<void> {
    this.closing = false;
    this.ev.onStatus("connecting");
    await this.connect();
  }

  private async connect(): Promise<void> {
    let info: SessionInfo;
    try {
      info = await fetchSession(this.request);
    } catch (e) {
      if (this.attempt === 0 && !this.ws) {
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

    ws.onopen = () => {
      this.attempt = 0;
      this.why = "";
      this.tries = 0;
      this.connBytes = 0;
      this.lastHeard = Date.now();
      // What was said while the socket was down goes first, in order.
      for (const pcm of this.backlog) this.push(ws, pcm);
      this.backlog = [];
      this.backlogBytes = 0;
      // Deepgram closes a socket that hears nothing for about 10 s. When no
      // audio is flowing (waiting for a click, a dropped desk feed), keep it
      // open so speech is picked up the moment audio returns.
      if (this.keepAlive) clearInterval(this.keepAlive);
      this.keepAlive = setInterval(() => {
        const now = Date.now();
        if (ws.readyState === WebSocket.OPEN && now - this.lastSend > 4000) ws.send(JSON.stringify({ type: "KeepAlive" }));
        // Audio going out and nothing coming back: the socket is dead.
        else if (now - this.lastSend <= 4000 && now - this.lastHeard > SILENT_SOCKET_MS) {
          this.failed(typeof navigator !== "undefined" && navigator.onLine === false ? "the computer was offline" : "the transcription service stopped answering");
          this.abandon(ws, "went silent");
        }
      }, 4000);
      this.ev.onStatus("live");
    };
    ws.onmessage = (m) => {
      this.lastHeard = Date.now();
      if (typeof m.data !== "string") return;
      let msg: DeepgramResult;
      try {
        msg = JSON.parse(m.data);
      } catch {
        return;
      }
      if (msg.type !== "Results") return;
      const text = msg.channel?.alternatives?.[0]?.transcript ?? "";
      const heardTo = (msg.start ?? 0) + (msg.duration ?? 0);
      const lagMs = Math.max(0, Math.round((this.connBytes / 2 / this.sampleRate - heardTo) * 1000));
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
    return this.why ? `${this.why}${this.tries > 1 ? ` (${this.tries} tries)` : ""}` : "";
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
      this.push(this.ws, pcm);
      return;
    }
    if (this.closing) return;
    // No socket yet, or reconnecting: hold it. Past the limit the oldest
    // audio goes, so a long outage can't fill memory or flood the socket.
    this.backlog.push(pcm);
    this.backlogBytes += pcm.byteLength;
    while (this.backlogBytes > BACKLOG_MAX_BYTES && this.backlog.length) {
      this.backlogBytes -= this.backlog.shift()!.byteLength;
    }
  }

  /** How much audio is waiting for the socket, in seconds. */
  get backlogSeconds(): number {
    return this.backlogBytes / 2 / this.sampleRate;
  }

  private push(ws: WebSocket, pcm: ArrayBuffer) {
    ws.send(pcm);
    this.lastSend = Date.now();
    this.bytesSent += pcm.byteLength;
    this.connBytes += pcm.byteLength;
  }

  /** Seconds of audio sent so far (16-bit mono). */
  get audioSeconds(): number {
    return this.bytesSent / 2 / this.sampleRate;
  }

  stop() {
    this.closing = true;
    this.backlog = [];
    this.backlogBytes = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.openTimer) clearTimeout(this.openTimer);
    if (this.keepAlive) clearInterval(this.keepAlive);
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
