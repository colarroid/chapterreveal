// Where the offline models come from: our own model host (model-host/, its
// own small Vercel project), not the app's deployment. Three models, 230 MB,
// were in every deployment of the app and kept Vercel's storage near full;
// the host deploys only when a model changes.
//
// The files keep the paths they had on the app's site, and each is kept in
// the browser under its old address here (/listen-offline/models/…,
// /verse-match/model.onnx), so a computer that has one already never fetches
// it again. The workers list the same: public/verse-match/worker.mjs (FROM)
// and scripts/listen-offline/worker.src.mjs (HOST).

export const MODEL_HOST = "https://models.reedark.com";

/** The paths here whose files are on the model host: a path, or the start of some. */
export const ON_MODEL_HOST = ["/listen-offline/models/", "/verse-match/model.onnx"];

/** Where to fetch the file kept as `path` (a path on this site): the model host for a model, else here. */
export function modelSource(path: string, origin: string): string {
  const hosted = ON_MODEL_HOST.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));
  return new URL(path, hosted ? MODEL_HOST : origin).href;
}
