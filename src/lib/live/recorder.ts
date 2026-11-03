"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

// Worship recordings for ReedArk Song Lab (migration 0051). While Start
// worship is on (every church, unless switched off for it), the desk feed the console listens
// to is also recorded, in chunks of about 30 seconds. Each chunk is a file of
// its own (a new MediaRecorder for each, started before the last one stops,
// so nothing falls between them), kept in this browser (IndexedDB) and
// uploaded in the background, one at a time. Poor internet, a crash or a
// reload loses nothing: whatever is waiting goes up when the console is back.
//
// Recording must never get in the way of the service: anything that fails
// here is skipped quietly, and listening carries on.

export const RECORDINGS_BUCKET = "worship-recordings";
const CHUNK_MS = 30_000;
/**
 * A chunk shorter than this isn't saved: it's the sliver recorded as the
 * service ends, too short to be any use, and one was a broken file (110
 * bytes, no valid header) that stopped the Lab processing its service.
 */
const MIN_CHUNK_MS = 1000;
/** Voice quality: about 45 MB for a 2 hour service. */
const BITS_PER_SECOND = 48_000;
const SCREEN_EVERY_MS = 1000;
const RETRY_MS = 10_000;
/** Failed tries while online before a chunk is given up (recording switched off for the church, say): about a day. */
const MAX_TRIES = 8640;
/** Failures in a row before a pass stops, so a bad connection isn't hammered. */
const STOP_AFTER_FAILURES = 3;

const FORMATS = [
  { type: "audio/webm;codecs=opus", mime: "audio/webm", ext: "webm" },
  { type: "audio/ogg;codecs=opus", mime: "audio/ogg", ext: "ogg" },
  { type: "audio/mp4", mime: "audio/mp4", ext: "m4a" },
] as const;
type Format = (typeof FORMATS)[number];

/** The first format this browser can record, or null (no recording). */
export function pickFormat(supported: (type: string) => boolean): Format | null {
  return FORMATS.find((f) => supported(f.type)) ?? null;
}

/** What was on screen: a song's slide, or nothing from the song console. */
export interface OnScreen {
  kind: "song" | "none";
  song_id?: string | null;
  slide?: number | null;
}
/** What was on screen from `t` seconds into a chunk. */
export interface ScreenMark extends OnScreen {
  t: number;
}

const same = (a: OnScreen, b: OnScreen) => a.kind === b.kind && (a.song_id ?? null) === (b.song_id ?? null) && (a.slide ?? null) === (b.slide ?? null);

/** `marks` with `now` added at `t` seconds, if it differs from the last mark. */
export function markScreen(marks: ScreenMark[], t: number, now: OnScreen): ScreenMark[] {
  const last = marks[marks.length - 1];
  if (last && same(last, now)) return marks;
  return [...marks, { t: Math.max(0, Math.round(t * 10) / 10), kind: now.kind, song_id: now.song_id ?? null, slide: now.slide ?? null }];
}

/** Where a chunk lives in the bucket: <church>/<service>/<start ms>.<ext>. */
export const chunkPath = (churchId: string, serviceId: string, startMs: number, ext: string) => `${churchId}/${serviceId}/${startMs}.${ext}`;

interface QueuedChunk {
  path: string;
  church_id: string;
  service_id: string;
  started_at: string;
  duration_ms: number;
  mime: string;
  on_screen: ScreenMark[];
  blob: Blob;
  /** The file is in the bucket; only its row is left. */
  uploaded?: boolean;
  tries?: number;
}

// ---- The queue in this browser ----------------------------------------------

const DB_NAME = "reedark.recordings";
const STORE = "chunks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "path" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB when the browser allows it; otherwise held in memory for this page. */
class ChunkStore {
  private db: Promise<IDBDatabase | null> = openDb().catch(() => null);
  private memory = new Map<string, QueuedChunk>();

  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    const db = await this.db;
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async put(c: QueuedChunk) {
    try {
      if (await this.db) return void (await this.run("readwrite", (s) => s.put(c)));
    } catch {}
    this.memory.set(c.path, c);
  }
  async all(): Promise<QueuedChunk[]> {
    let saved: QueuedChunk[] = [];
    try {
      saved = ((await this.run("readonly", (s) => s.getAll())) as QueuedChunk[] | undefined) ?? [];
    } catch {}
    return [...saved, ...this.memory.values()].sort((a, b) => a.started_at.localeCompare(b.started_at));
  }
  async remove(path: string) {
    this.memory.delete(path);
    try {
      await this.run("readwrite", (s) => s.delete(path));
    } catch {}
  }
}

// ---- Uploads ------------------------------------------------------------------

const duplicate = (e: { message?: string; statusCode?: string } | null) => !!e && (e.statusCode === "409" || /exists|duplicate/i.test(e.message ?? ""));

class Uploader {
  private store = new ChunkStore();
  private sending = false;

  constructor(private supabase: SupabaseClient) {
    window.addEventListener("online", () => void this.flush());
    setInterval(() => void this.flush(), RETRY_MS);
    // Anything left from an earlier session goes up straight away.
    void this.flush();
  }

  async add(c: QueuedChunk) {
    await this.store.put(c);
    void this.flush();
  }

  async flush() {
    if (this.sending || !navigator.onLine) return;
    this.sending = true;
    try {
      // One chunk that keeps failing doesn't hold up the ones behind it.
      let failures = 0;
      for (const c of await this.store.all()) {
        if (!navigator.onLine || failures >= STOP_AFTER_FAILURES) break;
        if (!(await this.send(c))) {
          failures++;
          const tries = (c.tries ?? 0) + 1;
          if (tries >= MAX_TRIES) await this.store.remove(c.path);
          else await this.store.put({ ...c, tries });
          continue;
        }
        failures = 0;
        await this.store.remove(c.path);
      }
    } finally {
      this.sending = false;
    }
  }

  /** Uploads the file, then its row. True when both are in. */
  private async send(c: QueuedChunk): Promise<boolean> {
    try {
      if (!c.uploaded) {
        const { error } = await this.supabase.storage.from(RECORDINGS_BUCKET).upload(c.path, c.blob, { contentType: c.mime, upsert: false });
        // Already there: an earlier try got the file in but not the answer back.
        if (error && !duplicate(error as { message?: string; statusCode?: string })) return false;
        c.uploaded = true;
        await this.store.put(c);
      }
      const row = { path: c.path, church_id: c.church_id, service_id: c.service_id, started_at: c.started_at, duration_ms: c.duration_ms, bytes: c.blob.size, mime: c.mime, on_screen: c.on_screen };
      // A plain insert: members may only add rows (migration 0051), and an
      // upsert's ON CONFLICT needs read access too, so it's refused. A row
      // already there (an earlier try got it in) counts as done.
      const { error } = await this.supabase.from("worship_chunks").insert(row);
      if (error && error.code !== "23505") {
        console.warn("Worship recording: could not save", c.path, error.message);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}

let uploader: Uploader | null = null;
const uploads = (supabase: SupabaseClient) => (uploader ??= new Uploader(supabase));

/** Sends chunks left in this browser by an earlier session (a crash mid-service, say). */
export function resumeRecordingUploads(supabase: SupabaseClient) {
  if (typeof indexedDB !== "undefined") uploads(supabase);
}

// ---- The recorder ---------------------------------------------------------------

export interface RecorderOptions {
  churchId: string;
  serviceId: string;
  /** What's on screen now; asked every second. */
  screen: () => OnScreen;
}

interface Running {
  rec: MediaRecorder;
  startMs: number;
  marks: ScreenMark[];
  parts: Blob[];
}

export class WorshipRecorder {
  private current: Running | null = null;
  private rotate: ReturnType<typeof setInterval> | null = null;
  private sample: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  private constructor(
    private stream: MediaStream,
    private format: Format,
    private o: RecorderOptions,
    private up: Uploader,
  ) {}

  /** Starts recording `stream`, or returns null when this browser can't record. */
  static start(stream: MediaStream, o: RecorderOptions, supabase: SupabaseClient): WorshipRecorder | null {
    if (typeof MediaRecorder === "undefined" || typeof indexedDB === "undefined") return null;
    const format = pickFormat((t) => MediaRecorder.isTypeSupported(t));
    if (!format) return null;
    const r = new WorshipRecorder(stream, format, o, uploads(supabase));
    try {
      r.next();
    } catch {
      return null;
    }
    r.rotate = setInterval(() => r.next(), CHUNK_MS);
    r.sample = setInterval(() => r.mark(), SCREEN_EVERY_MS);
    return r;
  }

  private screenNow(): OnScreen {
    try {
      return this.o.screen();
    } catch {
      return { kind: "none" };
    }
  }

  private mark() {
    const c = this.current;
    if (c) c.marks = markScreen(c.marks, (Date.now() - c.startMs) / 1000, this.screenNow());
  }

  /** Starts the next chunk, then finishes the one before. */
  private next() {
    if (this.stopped) return;
    const prev = this.current;
    try {
      const rec = new MediaRecorder(this.stream, { mimeType: this.format.type, audioBitsPerSecond: BITS_PER_SECOND });
      const run: Running = { rec, startMs: Date.now(), marks: markScreen([], 0, this.screenNow()), parts: [] };
      rec.ondataavailable = (e) => e.data.size > 0 && run.parts.push(e.data);
      rec.onstop = () => this.save(run);
      rec.start();
      this.current = run;
    } catch {
      this.current = null;
    }
    this.finish(prev);
  }

  private finish(run: Running | null) {
    if (run && run.rec.state !== "inactive") {
      try {
        run.rec.stop();
      } catch {}
    }
  }

  private save(run: Running) {
    if (!run.parts.length || Date.now() - run.startMs < MIN_CHUNK_MS) return;
    const blob = new Blob(run.parts, { type: this.format.mime });
    void this.up.add({
      path: chunkPath(this.o.churchId, this.o.serviceId, run.startMs, this.format.ext),
      church_id: this.o.churchId,
      service_id: this.o.serviceId,
      started_at: new Date(run.startMs).toISOString(),
      duration_ms: Math.min(600_000, Date.now() - run.startMs),
      mime: this.format.mime,
      on_screen: run.marks,
      blob,
    });
  }

  /** Finishes the last chunk; it uploads like the others. */
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.rotate) clearInterval(this.rotate);
    if (this.sample) clearInterval(this.sample);
    this.finish(this.current);
    this.current = null;
  }
}
