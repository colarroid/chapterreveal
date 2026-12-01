import { describe, expect, it } from "vitest";
import { slideVideoUrls } from "./device-video";

describe("the videos fetched ahead", () => {
  it("the slides' video layers (on Cloudinary), each once; nothing else", () => {
    const v = "https://res.cloudinary.com/own/video/upload/q_auto/c/v.mp4";
    const data = { initial: [{ canvas: { layers: [{ type: "video", src: v }, { type: "image", src: "https://res.cloudinary.com/own/image/upload/c/p" }] } }, { canvas: { layers: [{ type: "video", src: v }, { type: "video", src: "https://evil.example/x.mp4" }] } }] };
    expect(slideVideoUrls(data)).toEqual([v]);
    expect(slideVideoUrls(null)).toEqual([]);
  });
});
