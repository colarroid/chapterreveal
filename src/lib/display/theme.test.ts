import { describe, expect, it } from "vitest";
import { cleanDisplay, cleanTheme, DEFAULT_DISPLAY, DEFAULT_LOWER, DEFAULT_LYRICS_VIDEO, DEFAULT_SCRIPTURE_VIDEO, isOwnMedia, PRESETS } from "./theme";

process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = "demo-church";
const own = "https://res.cloudinary.com/demo-church/image/upload/f_auto,q_auto,w_1920,c_limit/scriptures/backgrounds/church-1/abc123";

describe("display themes", () => {
  it("falls back to the shared videos when nothing is set: Fadedlights for scripture, the dot wave for lyrics", () => {
    expect(cleanDisplay(undefined)).toEqual(DEFAULT_DISPLAY);
    expect(cleanDisplay(undefined).scripture.background).toEqual({ type: "video", url: DEFAULT_SCRIPTURE_VIDEO });
    expect(cleanDisplay(undefined).songs.background).toEqual({ type: "video", url: DEFAULT_LYRICS_VIDEO });
  });

  it("keeps every preset intact", () => {
    for (const p of PRESETS) expect(cleanTheme(p.theme, DEFAULT_DISPLAY.scripture)).toEqual(p.theme);
  });

  it("only accepts this app's own uploaded backgrounds", () => {
    expect(isOwnMedia(own)).toBe(true);
    expect(isOwnMedia("https://evil.example/x.jpg")).toBe(false);
    expect(isOwnMedia("/templates/prayer-point/night.jpg")).toBe(true);
    expect(isOwnMedia("/templates/../secret.jpg")).toBe(false);
    expect(isOwnMedia("//evil.example/templates/a/b.jpg")).toBe(false);
    expect(isOwnMedia(`${own}/../../other`)).toBe(false);
    // Another Cloudinary account, or outside the backgrounds folder.
    expect(isOwnMedia(own.replace("demo-church", "someone-else"))).toBe(false);
    expect(isOwnMedia("https://res.cloudinary.com/demo-church/image/upload/other/x")).toBe(false);
    expect(isOwnMedia("https://res.cloudinary.com/demo-church/video/upload/q_auto,w_1920,c_limit/scriptures/backgrounds/church-1/clip.mp4")).toBe(true);
    // Pages of an imported presentation: a PDF, or a PowerPoint converted to one.
    const page = "https://res.cloudinary.com/demo-church/image/upload/pg_3,q_auto,w_1920,c_limit/scriptures/backgrounds/church-1/imp_ab12";
    expect(isOwnMedia(`${page}.jpg`)).toBe(true);
    expect(isOwnMedia(`${page}.pptx.jpg`)).toBe(true);
    expect(isOwnMedia(`${page}.pptx`)).toBe(false);
    // An imported slide's words, cut from its words page (a second step of settings), see-through.
    const words = "https://res.cloudinary.com/demo-church/image/upload/pg_5,dn_300,w_2400,c_scale/c_crop,x_96,y_42,w_2208,h_435/scriptures/backgrounds/church-1/imp_ab12.pptx.png";
    expect(isOwnMedia(words)).toBe(true);
    expect(isOwnMedia(words.replace("demo-church", "someone-else"))).toBe(false);
    expect(isOwnMedia(words.replace("scriptures/backgrounds", "other"))).toBe(false);
    expect(isOwnMedia(`${page}.exe.jpg`)).toBe(false);
    expect(isOwnMedia(`${page}.pptx.jpg/x`)).toBe(false);
    const t = cleanTheme({ ...PRESETS[0].theme, background: { type: "image", url: "https://evil.example/x.jpg" } }, DEFAULT_DISPLAY.scripture);
    expect(t.background).toEqual(DEFAULT_DISPLAY.scripture.background);
  });

  it("keeps the animated-gradient choice, and only as true", () => {
    const g = { type: "gradient", from: "#ffc500", to: "#c21500", angle: 90 };
    expect(cleanTheme({ ...PRESETS[0].theme, background: { ...g, animate: true } }, DEFAULT_DISPLAY.scripture).background).toEqual({ ...g, animate: true });
    expect(cleanTheme({ ...PRESETS[0].theme, background: { ...g, animate: "yes" } }, DEFAULT_DISPLAY.scripture).background).toEqual(g);
  });

  it("rejects colours and values that aren't plain", () => {
    const t = cleanTheme(
      { ...PRESETS[0].theme, textColor: "red; background:url(x)", accentColor: "#12345", scale: 9, dim: -1, font: "comic", align: "right", position: "side" },
      DEFAULT_DISPLAY.scripture,
    );
    expect(t.textColor).toBe("#ffffff");
    expect(t.accentColor).toBe(DEFAULT_DISPLAY.scripture.accentColor);
    expect(t.scale).toBe(1.4);
    expect(t.dim).toBe(0);
    expect(t.font).toBe("inter");
    expect(t.align).toBe("center");
    expect(t.position).toBe("middle");
  });

  it("gives older saved looks a default lower third, and checks a saved one", () => {
    const old: Record<string, unknown> = { ...PRESETS[0].theme };
    delete old.lower;
    expect(cleanTheme(old, DEFAULT_DISPLAY.scripture).lower).toEqual({ position: "bottom", align: "center", color: "#ffffff", scale: 0.7, uppercase: false, width: 90, height: 15, shadow: true });
    // Lyrics start wider and in capitals.
    expect(cleanTheme(old, DEFAULT_DISPLAY.songs).lower).toEqual({ position: "bottom", align: "center", color: "#ffffff", scale: 0.7, uppercase: true, width: 95, height: 15, shadow: true });
    const t = cleanTheme({ ...PRESETS[0].theme, lower: { position: "top", align: "right", color: "#1C1C1C", scale: 5, uppercase: true, width: 10, height: 99, shadow: true } }, DEFAULT_DISPLAY.scripture);
    expect(t.lower).toEqual({ position: "top", align: "right", color: "#1C1C1C", scale: 1.6, uppercase: true, width: 30, height: 60, shadow: true });
    expect(cleanTheme({ ...PRESETS[0].theme, lower: { position: "side", align: "middle", color: "red", scale: "big", width: "wide" } }, DEFAULT_DISPLAY.scripture).lower).toEqual({
      position: "bottom",
      align: "center",
      color: "#ffffff",
      scale: 0.7,
      uppercase: false,
      width: 90,
      height: 15,
      shadow: true,
    });
    // Turned off, it stays off.
    expect(cleanTheme({ ...PRESETS[0].theme, lower: { ...DEFAULT_LOWER, shadow: false } }, DEFAULT_DISPLAY.scripture).lower.shadow).toBe(false);
  });
});

describe("the Neon lyrics style", () => {
  it("is kept when chosen, and nothing else changes for a look without it", () => {
    expect(cleanTheme({ ...DEFAULT_DISPLAY.songs, style: "neon" }, DEFAULT_DISPLAY.songs).style).toBe("neon");
    expect(cleanTheme(DEFAULT_DISPLAY.scripture, DEFAULT_DISPLAY.scripture)).not.toHaveProperty("style");
    // Every church's song lyrics are Neon unless it chose Standard.
    expect(DEFAULT_DISPLAY.songs.style).toBe("neon");
    expect(cleanTheme({ ...DEFAULT_DISPLAY.songs, style: "sparkly" }, DEFAULT_DISPLAY.songs)).not.toHaveProperty("style");
  });

  it("takes over from Ember, which is gone", () => {
    expect(cleanTheme({ ...DEFAULT_DISPLAY.songs, style: "ember" } as never, DEFAULT_DISPLAY.songs).style).toBe("neon");
  });
});

describe("a lower third's band (the background behind its words)", () => {
  const lowerWith = (band: unknown) => cleanTheme({ ...PRESETS[0].theme, lower: { ...DEFAULT_LOWER, band } }, DEFAULT_DISPLAY.scripture).lower;
  it("keeps one of the church's uploaded pictures", () => {
    expect(lowerWith({ type: "image", url: own }).band).toEqual({ type: "image", url: own });
  });
  it("has none when unset, and drops a colour, a gradient, a video or a picture from elsewhere", () => {
    expect(lowerWith({ type: "color", color: "#0b1a3a" })).not.toHaveProperty("band");
    expect(lowerWith({ type: "gradient", from: "#0b1a3a", to: "#1d4ed8", angle: 90 })).not.toHaveProperty("band");
    expect(lowerWith(undefined)).not.toHaveProperty("band");
    expect(lowerWith({ type: "video", url: own })).not.toHaveProperty("band");
    expect(lowerWith({ type: "image", url: "https://evil.example/x.jpg" })).not.toHaveProperty("band");
  });
});
