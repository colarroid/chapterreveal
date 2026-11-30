// Finds the verses a line sounds like, in the console's browser, with no
// internet once its files are here (lib/scripture/verse-match.ts starts it).
//
//  - model.onnx: bge-small-en-v1.5 (MIT licence, BAAI), 8-bit. A line in,
//    384 numbers out that sit near those of lines that mean the same.
//    Fetched from Hugging Face at a fixed revision (the same bytes always; not
//    deployed with the site, which kept Vercel's storage near full), kept in
//    this browser by its old address here, so a computer that has it already
//    doesn't fetch it again.
//  - verses.i8: the same numbers for every verse, worked out ahead from the
//    KJV and the Berean Standard Bible (both public domain), the two
//    averaged; 8-bit, scaled by 127 × 4. verses.refs: book (from 0), chapter
//    and verse, 3 bytes a verse, in the same order.
//    (scripts/build-verse-index.mjs makes both.)
//  - ort.wasm.bundle.min.mjs and its .wasm: ONNX Runtime Web 1.31.1 (MIT).
//
// Kept in this browser's cache after the first time, so a reload without
// the internet still has them. In a worker so the console never waits on it.

import * as ort from "./ort.wasm.bundle.min.mjs";
import { readVocab, tokenize } from "./tokenize.mjs";

/** Bump with any file here, so browsers fetch the new ones. */
const VERSION = "1";
const CACHE = "reedark-verse-match-v" + VERSION;
const DIMS = 384;
const SCALE = 127 * 4;
/** Files from elsewhere, by name: checked byte for byte against what was deployed (2026-11-30). As in lib/model-sources.ts. */
const FROM = {
  "model.onnx": "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/onnx/model_quantized.onnx",
};

async function file(name) {
  const url = new URL(name, import.meta.url).href;
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const kept = await cache.match(url);
    if (kept) return kept.arrayBuffer();
  } catch {
    // No cache here (private mode): straight from the network.
  }
  const res = await fetch(FROM[name] ?? url);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const copy = res.clone();
  if (cache) await cache.put(url, copy).catch(() => {});
  return res.arrayBuffer();
}

let ready = null;

function load() {
  ready ??= (async () => {
    // Old versions' files: gone.
    try {
      for (const name of await caches.keys()) if (name.startsWith("reedark-verse-match-") && name !== CACHE) await caches.delete(name);
    } catch {}
    const [wasm, model, vocab, verses, refs] = await Promise.all([
      file("ort-wasm-simd-threaded.wasm"),
      file("model.onnx"),
      file("vocab.txt"),
      file("verses.i8"),
      file("verses.refs"),
    ]);
    ort.env.wasm.wasmBinary = wasm;
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
    return {
      session,
      vocab: readVocab(new TextDecoder().decode(vocab)),
      verses: new Int8Array(verses),
      refs: new Uint8Array(refs),
    };
  })();
  ready.catch(() => (ready = null));
  return ready;
}

/** The line's numbers: the first token's output, made length 1. */
async function embed({ session, vocab }, text) {
  const ids = tokenize(text, vocab);
  const n = ids.length;
  const big = (fill) => new ort.Tensor("int64", BigInt64Array.from(fill), [1, n]);
  const out = await session.run({
    input_ids: big(ids.map(BigInt)),
    attention_mask: big(ids.map(() => 1n)),
    token_type_ids: big(ids.map(() => 0n)),
  });
  const hidden = out.last_hidden_state.data;
  const v = new Float32Array(DIMS);
  let len = 0;
  for (let k = 0; k < DIMS; k++) {
    v[k] = hidden[k];
    len += v[k] * v[k];
  }
  len = Math.sqrt(len) || 1;
  for (let k = 0; k < DIMS; k++) v[k] /= len;
  return v;
}

/** The `k` verses nearest the line, nearest first, scored -1 to 1. */
function nearest({ verses, refs }, q, k) {
  const count = refs.length / 3;
  const top = [];
  for (let i = 0; i < count; i++) {
    let d = 0;
    const at = i * DIMS;
    for (let j = 0; j < DIMS; j++) d += q[j] * verses[at + j];
    if (top.length < k || d > top[top.length - 1].d) {
      top.push({ i, d });
      top.sort((a, b) => b.d - a.d);
      if (top.length > k) top.pop();
    }
  }
  return top.map(({ i, d }) => ({ book: refs[i * 3], chapter: refs[i * 3 + 1], verse: refs[i * 3 + 2], score: d / SCALE }));
}

/**
 * The verses of one book (or one chapter of it) that some lines describe:
 * each verse scored by its closest line, the best `k`. For a passage named
 * and then described ("Philippians two… people should treat others first").
 */
function within({ verses, refs }, qs, scope, k) {
  const count = refs.length / 3;
  const scored = [];
  for (let i = 0; i < count; i++) {
    if (refs[i * 3] !== scope.book || (scope.chapter !== undefined && refs[i * 3 + 1] !== scope.chapter)) continue;
    const at = i * DIMS;
    let best = -Infinity;
    for (const q of qs) {
      let d = 0;
      for (let j = 0; j < DIMS; j++) d += q[j] * verses[at + j];
      if (d > best) best = d;
    }
    scored.push({ i, d: best });
  }
  scored.sort((a, b) => b.d - a.d);
  return scored.slice(0, k).map(({ i, d }) => ({ book: refs[i * 3], chapter: refs[i * 3 + 1], verse: refs[i * 3 + 2], score: d / SCALE }));
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "load") {
    try {
      await load();
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "failed", error: String(err?.message ?? err) });
    }
    return;
  }
  // Any texts as numbers (the Slides console's cues compare what's said now
  // with what was said before a slide went up: lib/slides/cues.ts).
  if (msg.type === "embed") {
    try {
      const m = await load();
      const vectors = [];
      for (const text of msg.texts) vectors.push(await embed(m, text));
      self.postMessage({ type: "embedded", id: msg.id, vectors }, vectors.map((v) => v.buffer));
    } catch (err) {
      self.postMessage({ type: "embedded", id: msg.id, vectors: null, error: String(err?.message ?? err) });
    }
    return;
  }
  if (msg.type === "within") {
    try {
      const m = await load();
      const qs = [];
      for (const line of msg.lines) qs.push(await embed(m, line));
      self.postMessage({ type: "match", id: msg.id, hits: within(m, qs, msg.scope, msg.k ?? 5) });
    } catch (err) {
      self.postMessage({ type: "match", id: msg.id, hits: null, error: String(err?.message ?? err) });
    }
    return;
  }
  if (msg.type === "match") {
    try {
      const m = await load();
      const hits = nearest(m, await embed(m, msg.text), msg.k ?? 3);
      self.postMessage({ type: "match", id: msg.id, hits });
    } catch (err) {
      self.postMessage({ type: "match", id: msg.id, hits: null, error: String(err?.message ?? err) });
    }
  }
};
