// Where the offline models come from. They're open models on Hugging Face,
// fetched at a fixed revision (checked byte for byte against what the site
// used to serve, 2026-11-30), so they aren't deployed with the site: three
// models, 230 MB in every deployment, kept Vercel's storage near full.
//
// Each is still kept in the browser under its old address here
// (/listen-offline/models/…, /verse-match/model.onnx), so a computer that has
// one already never fetches it again. The workers read them by the same
// addresses: public/verse-match/worker.mjs (FROM) and
// scripts/listen-offline/worker.src.mjs (MODELS), which list the same.

const HUB = "https://huggingface.co/";

/** An address here, or the start of one, and where its file is. */
export const MODEL_SOURCES: Record<string, string> = {
  "/listen-offline/models/onnx-community/moonshine-base-ONNX/": `${HUB}onnx-community/moonshine-base-ONNX/resolve/b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad/`,
  "/listen-offline/models/workmind/moonshine-streaming-small-ONNX/": `${HUB}Workmind/moonshine-streaming-small-ONNX/resolve/bfd8beba2893ce694f67ce7c7424843ba3ae91eb/`,
  "/verse-match/model.onnx": `${HUB}Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/onnx/model_quantized.onnx`,
};

/** Where to fetch the file kept as `path` (a path on this site): elsewhere for a model, else here. */
export function modelSource(path: string, origin: string): string {
  for (const [from, to] of Object.entries(MODEL_SOURCES)) {
    if (path === from) return to;
    if (from.endsWith("/") && path.startsWith(from)) return to + path.slice(from.length);
  }
  return new URL(path, origin).href;
}
