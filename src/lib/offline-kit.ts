"use client";

// Everything a console needs to run a service with the internet gone,
// downloaded when the consoles open: the church's Bibles and the word study
// and the slide pictures (the loading screen waits for these and shows each:
// console-loader.tsx), and the two models, the verse finder
// (lib/scripture/verse-match.ts) and offline listening, Moonshine v2 and
// then base as its fallback (lib/live/local-listen.ts), which start once the Bibles are in and carry on
// behind the console: nothing waits for them. Each part is kept in this
// browser, so after the first time it's only checked, which takes a moment.
// The songs and slides are each console's own steps (load-steps.ts).

import { BASE_FILES, V2_FILES } from "@/lib/live/local-listen";
import { modelSource } from "@/lib/model-sources";
import { warmTranslation } from "@/lib/scripture/bible";
import type { TranslationInfo } from "@/lib/scripture/translations";
import { warmWordStudy } from "@/lib/scripture/words";

export type KitKey = "bibles" | "pictures" | "verses" | "listening";

export interface KitPart {
  key: KitKey;
  label: string;
  state: "waiting" | "loading" | "done" | "failed";
  /** How far: Bibles counted, models in bytes. */
  done: number;
  total: number;
  unit: "count" | "bytes";
}

/**
 * The caches the workers read, by the same names and addresses
 * (public/verse-match/worker.mjs, scripts/listen-offline/worker.src.mjs):
 * bump these with their VERSION.
 */
const VERSE_CACHE = "reedark-verse-match-v1";
const LISTEN_CACHE = "reedark-listen-offline-v1"; // as LISTEN_CACHE in lib/live/local-listen.ts
const RUNTIME = "/verse-match/ort-wasm-simd-threaded.wasm";
const VERSE_FILES = [RUNTIME, "/verse-match/model.onnx", "/verse-match/vocab.txt", "/verse-match/verses.i8", "/verse-match/verses.refs"];
/** Offline listening: Moonshine v2 (lib/live/local-listen.ts), and the clip each computer times it on. */
const LISTEN_FILES = [RUNTIME, ...V2_FILES, "/listen-offline/calibrate.s16"];
/** Moonshine base, the fallback: fetched once v2 is in. */
const FALLBACK_FILES = BASE_FILES;
/**
 * Each file's size, for the progress when the server sends one compressed
 * and doesn't say (only an estimate then: the bytes counted are uncompressed).
 */
const SIZES: Record<string, number> = {
  "/verse-match/ort-wasm-simd-threaded.wasm": 14848852,
  "/verse-match/model.onnx": 34014426,
  "/verse-match/vocab.txt": 231508,
  "/verse-match/verses.i8": 11943168,
  "/verse-match/verses.refs": 93306,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/config.json": 922,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/generation_config.json": 147,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/preprocessor_config.json": 128,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/tokenizer.json": 3761754,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/tokenizer_config.json": 135735,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/onnx/encoder_model_quantized.onnx": 20513063,
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/onnx/decoder_model_merged_quantized.onnx": 42498870,
  "/listen-offline/calibrate.s16": 187360,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/config.json": 1745,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/generation_config.json": 163,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/preprocessor_config.json": 284,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/processor_config.json": 340,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/special_tokens_map.json": 96,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/tokenizer.json": 3761754,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/tokenizer_config.json": 301,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/onnx/encoder_model_quantized.onnx": 74923158,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/onnx/decoder_model_merged_quantized.onnx": 90830447,
};
/** Bibles fetched ahead, besides the starred and the church's own: the first of the admin's list (as the console did). */
const FIRST_BIBLES = 10;

let parts: KitPart[] = [
  { key: "bibles", label: "Fetching Bible translations", state: "waiting", done: 0, total: 0, unit: "count" },
  { key: "pictures", label: "Saving slide pictures and backgrounds", state: "waiting", done: 0, total: 0, unit: "count" },
  { key: "verses", label: "Downloading the verse finder", state: "waiting", done: 0, total: 0, unit: "bytes" },
  { key: "listening", label: "Downloading the offline listening model", state: "waiting", done: 0, total: 0, unit: "bytes" },
];
const watchers = new Set<() => void>();

function set(key: KitKey, change: Partial<KitPart>) {
  parts = parts.map((p) => (p.key === key ? { ...p, ...change } : p));
  for (const w of watchers) w();
}

export const offlineKit = {
  get: () => parts,
  subscribe(fn: () => void) {
    watchers.add(fn);
    return () => void watchers.delete(fn);
  },
};

const absolute = (path: string) => new URL(path, location.origin).href;

/**
 * Files into a cache, those not there already, with their bytes counted as
 * they come. All started together, so the total is known from the first
 * answers. Also into `also` (another cache sharing a file).
 */
async function cacheFiles(key: KitKey, cacheName: string, paths: string[], also?: { cacheName: string; paths: string[] }) {
  set(key, { state: "loading" });
  const cache = await caches.open(cacheName);
  const other = also ? await caches.open(also.cacheName) : null;
  const missing: string[] = [];
  for (const p of paths) if (!(await cache.match(absolute(p)))) missing.push(p);
  if (!missing.length) return set(key, { state: "done" });
  const responses = await Promise.all(missing.map((p) => fetch(modelSource(p, location.origin))));
  const bad = responses.findIndex((r) => !r.ok);
  if (bad >= 0) throw new Error(`${missing[bad]}: ${responses[bad].status}`);
  let done = 0;
  const total = responses.reduce((n, r, i) => n + (Number(r.headers.get("content-length")) || SIZES[missing[i]] || 0), 0);
  set(key, { done, total });
  await Promise.all(
    responses.map(async (res, i) => {
      const reader = res.body!.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        chunks.push(value);
        done += value.byteLength;
        set(key, { done, total: Math.max(total, done) });
      }
      const body = new Blob(chunks as BlobPart[]);
      const headers = { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream", "Content-Length": String(body.size) };
      const url = absolute(missing[i]);
      await cache.put(url, new Response(body, { headers }));
      if (other && also!.paths.includes(missing[i]) && !(await other.match(url))) await other.put(url, new Response(body, { headers }));
    }),
  );
  set(key, { state: "done", done: total, total });
}

/** Files into a cache, one at a time, those not there already; not counted in any part. */
async function quietly(cacheName: string, paths: string[]) {
  const cache = await caches.open(cacheName);
  for (const p of paths) {
    const url = absolute(p);
    if (await cache.match(url)) continue;
    const res = await fetch(modelSource(p, location.origin));
    if (!res.ok) throw new Error(`${p}: ${res.status}`);
    await cache.put(url, res);
  }
}

async function fetchBibles(info: { translationId: string; translations: TranslationInfo[]; starred: string[] }) {
  const ids = [...info.starred, info.translationId, ...info.translations.slice(0, FIRST_BIBLES).map((t) => t.id)].filter((id, i, all) => all.indexOf(id) === i);
  const list = ids.map((id) => info.translations.find((t) => t.id === id)).filter((t): t is TranslationInfo => !!t);
  // The Hebrew and Greek for word study count as one more.
  set("bibles", { state: "loading", done: 0, total: list.length + 1 });
  let done = 0;
  let failed = false;
  // A few at a time: quicker than one by one, without crowding a slow line.
  const queue = [...list];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        await warmTranslation(t).catch(() => (failed = true));
        set("bibles", { done: ++done });
      }
    }),
  );
  await warmWordStudy().catch(() => (failed = true));
  set("bibles", { done: ++done, state: failed ? "failed" : "done" });
}

/** Where the offline worker keeps pictures (public/sw.js, MEDIA): it answers the screens and consoles from here. */
export const MEDIA_CACHE = "scripture-media-v1";
/** At most this many pictures saved ahead (the newest slides' first). */
const MAX_PICTURES = 400;

/** Every picture on Cloudinary that `data` (slides, songs, themes) mentions: images only, not videos. */
export function pictureUrls(data: unknown): string[] {
  const text = JSON.stringify(data ?? null).replace(/\\\//g, "/");
  const found = text.match(/https:\/\/res\.cloudinary\.com\/[^"\s)\\]+?\/image\/upload\/[^"\s)\\]+/g) ?? [];
  return [...new Set(found)].slice(0, MAX_PICTURES);
}

/**
 * The pictures into the offline worker's store, as it would keep them on
 * first use (fetched with CORS so they're readable, asking for the formats
 * this browser takes, as an <img> does).
 */
async function savePictures(urls: string[]) {
  set("pictures", { state: "loading", done: 0, total: urls.length });
  const cache = await caches.open(MEDIA_CACHE);
  let done = 0;
  let failed = 0;
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        try {
          if (!(await cache.match(url, { ignoreVary: true }))) {
            const res = await fetch(url, { mode: "cors", credentials: "omit", headers: { Accept: PICTURE_ACCEPT } });
            if (res.ok) await cache.put(url, res);
            else failed++;
          }
        } catch {
          failed++;
        }
        set("pictures", { done: ++done });
      }
    }),
  );
  // A few missing (a picture deleted since) is fine; most missing means no internet.
  set("pictures", { state: failed > urls.length / 2 ? "failed" : "done" });
}

/** What Chrome asks for with an <img>: Cloudinary's f_auto answers in the best of them. */
const PICTURE_ACCEPT = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

let started: Promise<void> | null = null;

/**
 * Whether this computer is ready for a service with the internet gone, as far
 * as the models go (the verse finder and offline listening, which download
 * behind the console): "getting" with how far (0 to 1, by their bytes),
 * "ready", or "failed" (one couldn't download: offline the first time).
 */
export function offlineReadiness(p: KitPart[]): { state: "getting" | "ready" | "failed"; share: number } {
  const models = p.filter((k) => k.key === "verses" || k.key === "listening");
  if (models.some((k) => k.state === "failed")) return { state: "failed", share: 0 };
  if (models.every((k) => k.state === "done")) return { state: "ready", share: 1 };
  // Their sizes the first time (the verse finder about a quarter), each by its own bytes.
  const weight = { verses: 1, listening: 3 } as Record<string, number>;
  const share = models.reduce((n, k) => n + weight[k.key] * (k.state === "done" ? 1 : k.total ? k.done / k.total : 0), 0) / 4;
  return { state: "getting", share };
}

/** The parts the loading screen waits for: the models download behind the console. */
export const LOADER_WAITS: ReadonlySet<KitKey> = new Set(["bibles", "pictures"]);

/** A model that couldn't download is tried again this often, and at once when the internet comes back. */
const MODEL_RETRY_MS = 60_000;

/** Waits for the next try: the retry interval, or the computer coming back online. */
function nextTry(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      window.removeEventListener("online", done);
      resolve();
    };
    const t = setTimeout(done, MODEL_RETRY_MS);
    window.addEventListener("online", done);
  });
}

/**
 * A model, tried until it's in: offline listening and the verse finder must
 * be on this computer for a service with the internet gone (Harvesting Faith,
 * 2026-12-03: they weren't, and three and a half hours went unheard). While it
 * can't, the part is "failed" (the console says to connect to the internet).
 */
async function untilIn(key: KitKey, job: () => Promise<void>) {
  for (;;) {
    try {
      await job();
      return;
    } catch (e) {
      console.warn("Couldn't download", key, e);
      set(key, { state: "failed" });
    }
    await nextTry();
  }
}

/** Starts getting everything (once a page); resolves when the Bibles and pictures are in or have failed (the models go on trying until they're in). */
export function prepareOfflineKit(info: { translationId: string; translations: TranslationInfo[]; starred: string[] }, pictures: Promise<string[]>): Promise<void> {
  started ??= (async () => {
    if (typeof caches === "undefined") {
      for (const p of parts) set(p.key, { state: "failed" });
      return;
    }
    const run = (key: KitKey, job: () => Promise<void>) => job().catch((e) => {
      console.warn("Couldn't download", key, e);
      set(key, { state: "failed" });
    });
    // The Bibles first: the console needs one.
    await run("bibles", () => fetchBibles(info));
    // The models from now, behind the loading screen and then the console, while the pictures come in.
    // Each tried until it's in (untilIn); the kit's promise doesn't wait for the retries.
    const models = (async () => {
      await untilIn("verses", () => cacheFiles("verses", VERSE_CACHE, VERSE_FILES, { cacheName: LISTEN_CACHE, paths: [RUNTIME] }));
      // v2 first, all of it: then offline listening is ready. Moonshine base, the fallback, after it, quietly.
      await untilIn("listening", () => cacheFiles("listening", LISTEN_CACHE, LISTEN_FILES));
      await quietly(LISTEN_CACHE, FALLBACK_FILES).catch((e) => console.warn("Couldn't download the fallback listening model", e));
    })();
    await run("pictures", async () => savePictures(await pictures));
    void models;
  })();
  return started;
}
