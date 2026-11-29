import { describe, expect, it } from "vitest";
import { slideRange } from "@/app/(app)/(consoles)/songs/song-editor";
import { slidesToText } from "./songs";

describe("slideRange: a slide's lines in the editor's lyrics", () => {
  const slides = [
    { label: "Verse 1", text: "Down by the river of mercy\nI lay my burdens down" },
    { text: "Every morning brand new\nYour kindness follows me" },
    { label: "Chorus", text: "I love you Lord\nI lift my voice to you" },
  ];
  const text = slidesToText(slides);
  it("finds each slide's words exactly, after its label", () => {
    slides.forEach((s, i) => {
      const r = slideRange(slides, i)!;
      expect(text.slice(r.start, r.end)).toBe(s.text);
    });
  });
  it("nothing for a slide that isn't there", () => {
    expect(slideRange(slides, 3)).toBeNull();
    expect(slideRange(slides, -1)).toBeNull();
  });
});
