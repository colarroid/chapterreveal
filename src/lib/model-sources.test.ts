import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_HOST, modelSource } from "./model-sources";

const root = path.join(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");

describe("where the offline models come from", () => {
  it("a model's files from the model host, by the same path; the rest from here", () => {
    expect(modelSource("/listen-offline/models/onnx-community/moonshine-base-ONNX/onnx/encoder_model_quantized.onnx", "https://reedark.com")).toBe(
      `${MODEL_HOST}/listen-offline/models/onnx-community/moonshine-base-ONNX/onnx/encoder_model_quantized.onnx`,
    );
    expect(modelSource("/verse-match/model.onnx", "https://reedark.com")).toBe(`${MODEL_HOST}/verse-match/model.onnx`);
    expect(modelSource("/verse-match/verses.i8", "https://reedark.com")).toBe("https://reedark.com/verse-match/verses.i8");
    expect(modelSource("/listen-offline/calibrate.s16", "https://reedark.com")).toBe("https://reedark.com/listen-offline/calibrate.s16");
  });

  it("the workers fetch from the same host", () => {
    for (const f of ["scripts/listen-offline/worker.src.mjs", "public/listen-offline/worker.mjs", "public/verse-match/worker.mjs"]) expect(read(f), f).toContain(MODEL_HOST);
  });

  it("every file the app asks for is on the model host, and none in the app's deployment", () => {
    const kit = read("src/lib/offline-kit.ts");
    const asked = [...kit.matchAll(/"(\/(?:listen-offline\/models|verse-match\/model\.onnx)[^"]*)"/g)].map((m) => m[1]).filter((p) => !p.endsWith("/"));
    expect(asked.length).toBeGreaterThan(10);
    for (const p of asked) expect(fs.existsSync(path.join(root, "model-host", p)), p).toBe(true);
    expect(fs.existsSync(path.join(root, "public/listen-offline/models"))).toBe(false);
    expect(fs.existsSync(path.join(root, "public/verse-match/model.onnx"))).toBe(false);
  });
});
