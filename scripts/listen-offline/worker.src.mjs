// Source of public/listen-offline/worker.mjs: the speech model for listening
// with no internet (src/lib/live/local-listen.ts). Bundle it after a change,
// from a folder with esbuild 0.25 and @huggingface/transformers 4.3.2 installed:
//   node build.mjs worker.src.mjs <repo>/public/listen-offline/worker.mjs
// Two models (MIT licence, Useful Sensors), fetched from Hugging Face at a
// fixed revision (the same bytes always; not deployed with the site, which
// kept Vercel's storage near full) and kept in this browser by their old
// addresses here (/listen-offline/models/…), so a computer that has them
// already doesn't fetch them again:
// Moonshine base (onnx-community/moonshine-base-ONNX, 8-bit), on every
// computer; and Moonshine v2 streaming small (Workmind/moonshine-streaming-
// small-ONNX, 8-bit, loaded through transformers.js's Moonshine path as its
// card says), better but half as fast, fetched only by computers quick enough
// for it (src/lib/live/local-listen.ts). calibrate.s16 is a LibriSpeech clip
// (CC BY 4.0, Panayotov et al. 2015; 1272-128104-0000) to time a model on.
// The runtime is the one public/verse-match ships. Bump VERSION with any change.
import { pipeline, env } from "@huggingface/transformers";
import * as ort from "../verse-match/ort.wasm.bundle.min.mjs";

const VERSION = "1";
/** Each model on Hugging Face, at the revision checked byte for byte against what was deployed (2026-11-30). */
const CACHE = "reedark-listen-offline-v" + VERSION;
const MODELS = {
  base: { id: "onnx-community/moonshine-base-ONNX", revision: "b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad", kept: "onnx-community/moonshine-base-ONNX" },
  v2: { id: "Workmind/moonshine-streaming-small-ONNX", revision: "bfd8beba2893ce694f67ce7c7424843ba3ae91eb", kept: "workmind/moonshine-streaming-small-ONNX" },
};
const HUB = "https://huggingface.co/";
/** The address a model file is kept by in this browser: as when the site served it (lib/offline-kit.ts fetches it ahead under the same). */
function keptAs(key) {
  const url = String(key?.url ?? key);
  // Any revision (transformers.js asks for the config at "main" once, whatever it's told): the copy kept is the fixed one's.
  for (const m of Object.values(MODELS)) {
    const at = url.match(new RegExp(`^${HUB}${m.id}/resolve/[^/]+/(.+)$`));
    if (at) return new URL(`./models/${m.kept}/${at[1]}`, import.meta.url).href;
  }
  return url;
}
/** v2 reads audio in 5 ms frames (80 samples at 16 kHz): a piece is padded with silence to a whole number of them. */
const FRAME = 80;

async function kept(url) {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return hit.arrayBuffer();
  } catch {}
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (cache) await cache.put(url, res.clone()).catch(() => {});
  return res.arrayBuffer();
}

let setUp = null;
function prepare() {
  setUp ??= (async () => {
    try {
      for (const name of await caches.keys()) if (name.startsWith("reedark-listen-offline-") && name !== CACHE) await caches.delete(name);
    } catch {}
    // The model's files from Hugging Face, at the revision fixed above.
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    env.remoteHost = HUB;
    env.remotePathTemplate = "{model}/resolve/{revision}/";
    env.useBrowserCache = false;
    env.useCustomCache = true;
    env.customCache = {
      async match(key) {
        try {
          return (await (await caches.open(CACHE)).match(keptAs(key))) ?? undefined;
        } catch {
          return undefined;
        }
      },
      async put(key, res) {
        try {
          await (await caches.open(CACHE)).put(keptAs(key), res);
        } catch {}
      },
    };
    // The runtime and its .wasm from here, never a CDN (transformers.js points at one by default).
    env.useWasmCache = false;
    ort.env.wasm.wasmPaths = undefined;
    ort.env.wasm.wasmBinary = await kept(new URL("../verse-match/ort-wasm-simd-threaded.wasm", import.meta.url).href);
    ort.env.wasm.numThreads = 1;
  })();
  setUp.catch(() => (setUp = null));
  return setUp;
}

/** Each model's pipeline, loaded once; `model` is the one listening. */
const loaded = {};
let model = "base";
function load(which = model) {
  loaded[which] ??= prepare().then(() => pipeline("automatic-speech-recognition", MODELS[which].id, { revision: MODELS[which].revision, dtype: "q8", device: "wasm" }));
  loaded[which].catch(() => delete loaded[which]);
  return loaded[which];
}

/** The model's words for a piece: padded for v2, and at most as many as a piece this long can hold (against a model repeating itself). */
async function transcribe(asr, audio) {
  if (audio.length % FRAME) {
    const padded = new Float32Array(audio.length + FRAME - (audio.length % FRAME));
    padded.set(audio);
    audio = padded;
  }
  const out = await asr(audio, { max_new_tokens: Math.min(448, Math.ceil((audio.length / 16000) * 6.5) + 8) });
  return String(out?.text ?? "").trim();
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "load") {
    try {
      // Another model to listen with (it may already be loaded).
      const which = msg.model ?? model;
      await load(which);
      model = which;
      self.postMessage({ type: "ready", model });
    } catch (err) {
      self.postMessage({ type: "failed", error: String(err?.message ?? err) });
    }
  } else if (msg.type === "hear") {
    try {
      const asr = await load();
      self.postMessage({ type: "heard", id: msg.id, text: await transcribe(asr, msg.audio) });
    } catch (err) {
      self.postMessage({ type: "heard", id: msg.id, text: "", error: String(err?.message ?? err) });
    }
  } else if (msg.type === "calibrate") {
    // How many times faster than speech the model listening hears this computer's way: a clip, once to warm up, then timed.
    try {
      const asr = await load();
      const pcm = new Int16Array(await kept(new URL("./calibrate.s16", import.meta.url).href));
      const audio = Float32Array.from(pcm, (v) => v / 32768);
      await transcribe(asr, audio.subarray(0, 16000));
      const t = performance.now();
      await transcribe(asr, audio);
      self.postMessage({ type: "speed", model, times: audio.length / 16000 / ((performance.now() - t) / 1000) });
    } catch (err) {
      self.postMessage({ type: "speed", model, times: 0, error: String(err?.message ?? err) });
    }
  }
};
