// Errors in a church's browser, sent to our own table (client_errors,
// migration 0116) for the service check: until now only the server's errors
// were seen. Each error is counted once per page load (repeats add to its
// count), at most MAX_KINDS different ones, and sent together every minute and
// as the page goes, so a service is never slowed. Offline, they wait and go
// with the next send. Noise from browser extensions and dropped connections is
// left out. The desktop app sends the same reports.

import { LOADED_BUILD } from "@/lib/release";

export type ErrorKind = "error" | "rejection" | "render";

export interface ErrorReport {
  kind: ErrorKind;
  message: string;
  stack: string | null;
  times: number;
  first_at: string;
  page: string;
  service_id: string | null;
}

/** Different errors kept per page load: a page throwing in a loop sends a count, not a flood. */
export const MAX_KINDS = 20;
export const MESSAGE_MAX = 500;
export const STACK_MAX = 4000;

const NOISE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i, // another site's script: no detail to act on
  /Failed to fetch|NetworkError|Load failed|network connection was lost|The Internet connection appears to be offline/i, // connection dropped: the offline notice covers it
  /AbortError|The operation was aborted|signal is aborted/i,
  /^Non-Error promise rejection captured/i,
];
const EXTENSION = /(chrome|moz|safari(-web)?)-extension:\/\//;

/** Not ours, or nothing to act on. */
export function isNoise(message: string, stack: string | null): boolean {
  if (!message.trim()) return true;
  if (NOISE.some((re) => re.test(message))) return true;
  return !!stack && EXTENSION.test(stack);
}

/** What an error is, as a message and a stack, from whatever was thrown. */
export function describe(thrown: unknown): { message: string; stack: string | null } {
  if (thrown instanceof Error) return { message: `${thrown.name}: ${thrown.message}`, stack: thrown.stack ?? null };
  if (typeof thrown === "string") return { message: thrown, stack: null };
  try {
    return { message: JSON.stringify(thrown) ?? String(thrown), stack: null };
  } catch {
    return { message: String(thrown), stack: null };
  }
}

/** The same error from the same place counts as one. */
export function keyOf(kind: ErrorKind, message: string, stack: string | null): string {
  const at = stack?.split("\n").find((l) => /\bat\b|@/.test(l))?.trim() ?? "";
  return `${kind}|${message}|${at}`;
}

/** Errors waiting to be sent. */
export class ErrorQueue {
  private waiting = new Map<string, ErrorReport>();
  private seen = new Set<string>();

  add(kind: ErrorKind, thrown: unknown, page: string, serviceId: string | null, now = new Date()): boolean {
    const { message, stack } = describe(thrown);
    if (isNoise(message, stack)) return false;
    const key = keyOf(kind, message, stack);
    const there = this.waiting.get(key);
    if (there) {
      there.times += 1;
      return true;
    }
    if (this.seen.size >= MAX_KINDS && !this.seen.has(key)) return false;
    this.seen.add(key);
    this.waiting.set(key, {
      kind,
      message: message.slice(0, MESSAGE_MAX),
      stack: stack ? stack.slice(0, STACK_MAX) : null,
      times: 1,
      first_at: now.toISOString(),
      page: page.slice(0, 200),
      service_id: serviceId,
    });
    return true;
  }

  /** Everything waiting, taken out to send. */
  take(): ErrorReport[] {
    const out = [...this.waiting.values()];
    this.waiting.clear();
    return out;
  }

  /** A send that failed (offline): back in the queue, counts merged. */
  putBack(reports: ErrorReport[]): void {
    for (const r of reports) {
      const key = keyOf(r.kind, r.message, r.stack);
      const there = this.waiting.get(key);
      if (there) {
        there.times += r.times;
        there.first_at = r.first_at < there.first_at ? r.first_at : there.first_at;
      } else this.waiting.set(key, r);
    }
  }

  get size(): number {
    return this.waiting.size;
  }
}

// --- In the browser -------------------------------------------------------

const queue = new ErrorQueue();
let serviceId: string | null = null;
let started = false;

/** The service running now, so its errors line up with it in the service check. */
export function setErrorService(id: string | null): void {
  serviceId = id;
}

/** An error caught by the app itself (an error page), sent like the rest. */
export function reportError(thrown: unknown, kind: ErrorKind = "render"): void {
  if (typeof window === "undefined") return;
  queue.add(kind, thrown, location.pathname, serviceId);
}

const SEND_EVERY_MS = 60_000;

async function send(info: () => unknown, leaving = false): Promise<void> {
  if (!queue.size) return;
  const errors = queue.take();
  const body = JSON.stringify({ errors, console: info(), build: LOADED_BUILD });
  // As the page goes, a beacon: the browser sends it after the page has gone.
  if (leaving && typeof navigator.sendBeacon === "function") {
    navigator.sendBeacon("/api/errors", new Blob([body], { type: "application/json" }));
    return;
  }
  try {
    const res = await fetch("/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    // Signed out or refused: nothing to retry. A server error: try again later.
    if (res.status >= 500) queue.putBack(errors);
  } catch {
    queue.putBack(errors);
  }
}

/** Starts listening for errors on this page (once). */
export function startErrorReports(info: () => unknown): () => void {
  if (started || typeof window === "undefined") return () => {};
  started = true;
  const onError = (e: ErrorEvent) => queue.add("error", e.error ?? e.message, location.pathname, serviceId);
  const onRejection = (e: PromiseRejectionEvent) => queue.add("rejection", e.reason, location.pathname, serviceId);
  const onHide = () => void send(info, true);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("pagehide", onHide);
  const timer = window.setInterval(() => void send(info), SEND_EVERY_MS);
  return () => {
    started = false;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("pagehide", onHide);
    window.clearInterval(timer);
  };
}
