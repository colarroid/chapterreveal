// Bundles the offline-listening worker: transformers.js (web build) with its
// ONNX Runtime imports pointed at the copy public/verse-match already ships.
import { build } from "esbuild";
const [entry, out] = process.argv.slice(2);
const ORT = "../verse-match/ort.wasm.bundle.min.mjs";
await build({
  entryPoints: [entry],
  outfile: out,
  bundle: true,
  minify: true,
  // transformers.js finds its classes by name.
  keepNames: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  legalComments: "eof",
  conditions: ["browser"],
  plugins: [{
    name: "shared-ort",
    setup(b) {
      b.onResolve({ filter: /^onnxruntime-(web(\/webgpu)?|common)$|ort\.wasm\.bundle\.min\.mjs$/ }, () => ({ path: ORT, external: true }));
    },
  }],
});
