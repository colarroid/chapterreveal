import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_SOURCES, modelSource } from "./model-sources";

const root = path.join(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");

describe("where the offline models come from", () => {
  it("a model's files from Hugging Face at the fixed revision; the rest from here", () => {
    expect(modelSource("/listen-offline/models/onnx-community/moonshine-base-ONNX/onnx/encoder_model_quantized.onnx", "https://reedark.com")).toBe(
      "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad/onnx/encoder_model_quantized.onnx",
    );
    expect(modelSource("/verse-match/model.onnx", "https://reedark.com")).toMatch(/^https:\/\/huggingface\.co\/Xenova\/bge-small-en-v1\.5\/resolve\/[0-9a-f]{40}\/onnx\/model_quantized\.onnx$/);
    expect(modelSource("/verse-match/verses.i8", "https://reedark.com")).toBe("https://reedark.com/verse-match/verses.i8");
    expect(modelSource("/listen-offline/calibrate.s16", "https://reedark.com")).toBe("https://reedark.com/listen-offline/calibrate.s16");
  });

  it("the workers fetch the same revisions", () => {
    const listen = read("scripts/listen-offline/worker.src.mjs");
    const built = read("public/listen-offline/worker.mjs");
    const verses = read("public/verse-match/worker.mjs");
    for (const to of Object.values(MODEL_SOURCES)) {
      const revision = to.match(/resolve\/([0-9a-f]{40})\//)![1];
      expect(listen.includes(revision) || verses.includes(to), to).toBe(true);
      if (listen.includes(revision)) expect(built.includes(revision), "worker.mjs rebuilt").toBe(true);
    }
  });

  it("the models aren't deployed with the site", () => {
    expect(fs.existsSync(path.join(root, "public/listen-offline/models"))).toBe(false);
    expect(fs.existsSync(path.join(root, "public/verse-match/model.onnx"))).toBe(false);
  });
});
