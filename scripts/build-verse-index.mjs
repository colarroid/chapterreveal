// Builds public/verse-match/verses.i8 and verses.refs: every verse's numbers
// from bge-small-en-v1.5 (the same model the console runs), worked out from
// the KJV and the Berean Standard Bible (public domain, data/bibles), the two
// averaged so a paraphrase of either wording lands near, then 8-bit.
//
// Takes about 20 minutes on a laptop. Run from a folder that has
// @huggingface/transformers 4.3.2 installed (it isn't one of the app's
// packages), with the repo's path:
//   node /path/to/repo/scripts/build-verse-index.mjs /path/to/repo
// Bump VERSION in public/verse-match/worker.mjs after.
import fs from "node:fs";
import { pipeline } from "@huggingface/transformers";

const repo = process.argv[2];
const DIMS = 384;
const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });

async function verses(id) {
  const bible = JSON.parse(fs.readFileSync(`${repo}/data/bibles/${id}.json`, "utf8"));
  const refs = [], texts = [];
  bible.books.forEach((chs, b) => chs.forEach((vs, c) => vs.forEach((t, v) => {
    if (t && t.trim()) { refs.push(`${b}:${c + 1}:${v + 1}`); texts.push(t); }
  })));
  const vecs = new Float32Array(texts.length * DIMS);
  for (let i = 0; i < texts.length; i += 128) vecs.set((await embed(texts.slice(i, i + 128), { pooling: "cls", normalize: true })).data, i * DIMS);
  return { refs, vecs };
}

const kjv = await verses("kjv");
const bsb = await verses("bsb");
const inBsb = new Map(bsb.refs.map((r, i) => [r, i]));
const out = new Int8Array(kjv.refs.length * DIMS);
const refs = new Uint8Array(kjv.refs.length * 3);
kjv.refs.forEach((r, i) => {
  const j = inBsb.get(r);
  const v = new Float32Array(DIMS);
  let len = 0;
  for (let k = 0; k < DIMS; k++) {
    v[k] = kjv.vecs[i * DIMS + k] + (j !== undefined ? bsb.vecs[j * DIMS + k] : 0);
    len += v[k] * v[k];
  }
  len = Math.sqrt(len);
  // ×4 before 8 bits: the numbers of a length-1 vector are small.
  for (let k = 0; k < DIMS; k++) out[i * DIMS + k] = Math.max(-127, Math.min(127, Math.round((v[k] / len) * 127 * 4)));
  refs.set(r.split(":").map(Number), i * 3);
});
fs.writeFileSync(`${repo}/public/verse-match/verses.i8`, out);
fs.writeFileSync(`${repo}/public/verse-match/verses.refs`, refs);
console.log(kjv.refs.length, "verses");
