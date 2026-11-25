// Source of public/listen-offline/worker.mjs: the speech model for listening
// with no internet (src/lib/live/local-listen.ts). Bundle it after a change,
// from a folder with esbuild 0.25 and @huggingface/transformers 4.3.2 installed:
//   node build.mjs worker.src.mjs <repo>/public/listen-offline/worker.mjs
// The model, Moonshine base (MIT licence, Useful Sensors), from
// onnx-community/moonshine-base-ONNX (8-bit), is in public/listen-offline/models;
// the runtime is the one public/verse-match ships. Bump VERSION with any change.
import { pipeline, env } from "@huggingface/transformers";
import * as ort from "../verse-match/ort.wasm.bundle.min.mjs";

const VERSION = "1";
const CACHE = "reedark-listen-offline-v" + VERSION;
const MODEL = "onnx-community/moonshine-base-ONNX";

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

let ready = null;
function load() {
  ready ??= (async () => {
    try {
      for (const name of await caches.keys()) if (name.startsWith("reedark-listen-offline-") && name !== CACHE) await caches.delete(name);
    } catch {}
    // The model's files from this site (public/listen-offline/models), never Hugging Face.
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    env.remoteHost = new URL("./models/", import.meta.url).href;
    env.remotePathTemplate = "{model}/";
    env.useBrowserCache = false;
    env.useCustomCache = true;
    env.customCache = {
      async match(key) {
        try {
          return (await (await caches.open(CACHE)).match(key)) ?? undefined;
        } catch {
          return undefined;
        }
      },
      async put(key, res) {
        try {
          await (await caches.open(CACHE)).put(key, res);
        } catch {}
      },
    };
    // The runtime and its .wasm from here, never a CDN (transformers.js points at one by default).
    env.useWasmCache = false;
    ort.env.wasm.wasmPaths = undefined;
    ort.env.wasm.wasmBinary = await kept(new URL("../verse-match/ort-wasm-simd-threaded.wasm", import.meta.url).href);
    ort.env.wasm.numThreads = 1;
    return pipeline("automatic-speech-recognition", MODEL, { dtype: "q8", device: "wasm" });
  })();
  ready.catch(() => (ready = null));
  return ready;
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
  } else if (msg.type === "hear") {
    try {
      const asr = await load();
      const out = await asr(msg.audio);
      self.postMessage({ type: "heard", id: msg.id, text: String(out?.text ?? "").trim() });
    } catch (err) {
      self.postMessage({ type: "heard", id: msg.id, text: "", error: String(err?.message ?? err) });
    }
  }
};
