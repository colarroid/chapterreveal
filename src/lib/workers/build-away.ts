// Heavy work (the indexes, opening a PowerPoint), off the page's own thread. On the page it took
// seconds of a church laptop's time in small pieces, and every click and key
// waited between them (measured 2026-12-22: a console opened and left alone
// was busy 90% of its first ten seconds, frozen for up to half a second at a
// time). Here the console stays free while it happens.
//
// Null when there's no worker to be had (an old browser, its file not
// reachable offline): the caller builds on the page in small pieces, as
// before.

import type { Unzipped } from "fflate";
import type { PackedSongs, SongWords } from "@/lib/songs/matcher";

type Books = string[][][];

export type BuildJob =
  | { kind: "verses"; books: Books }
  | { kind: "overlap"; bibles: { books: Books }[] }
  | { kind: "plain"; books: Books }
  | { kind: "songs"; songs: SongWords[] }
  | { kind: "unzip"; bytes: Uint8Array }
  | { kind: "font"; bytes: Uint8Array };

interface Results {
  verses: ArrayBuffer;
  overlap: { df: Map<string, number>; verses: number };
  plain: string;
  songs: PackedSongs;
  unzip: Unzipped;
  /** Null: not a font that can be read. */
  font: Uint8Array | null;
}

export type BuildAnswer = { id: number; result?: unknown; failed?: boolean };

/** Closed this long after its last job: it holds tens of megabytes while open. */
const IDLE_MS = 10_000;

let worker: Worker | null = null;
let broken = false;
let nextId = 1;
let closing: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<number, (result: unknown) => void>();

function close() {
  worker?.terminate();
  worker = null;
}

function open(): Worker | null {
  if (worker) return worker;
  if (broken || typeof Worker === "undefined") return null;
  try {
    worker = new Worker(new URL("./build-index.worker.ts", import.meta.url), { type: "module" });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<BuildAnswer>) => {
    const done = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (!waiting.size) closing = setTimeout(close, IDLE_MS);
    done?.(e.data.failed ? null : e.data.result);
  };
  // It couldn't load, or ran out of memory: everything waiting is built on the page instead.
  worker.onerror = () => {
    broken = true;
    close();
    const all = [...waiting.values()];
    waiting.clear();
    for (const done of all) done(null);
  };
  return worker;
}

export function buildAway<J extends BuildJob>(job: J): Promise<Results[J["kind"]] | null> {
  const w = open();
  if (!w) return Promise.resolve(null);
  clearTimeout(closing);
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve as (r: unknown) => void);
    try {
      w.postMessage({ id, job });
    } catch {
      waiting.delete(id);
      resolve(null);
    }
  });
}
