import { describe, expect, it } from "vitest";
import { type CanvasDoc, addLayer, canvasFileIds, canvasVideoIds, countdownWithWords, DEFAULT_TRANSITION, forScreens, hasContent, resolveCountdowns, arrange, CANVAS_W, canvasPictures, canvasWords, duplicateLayer, emptyCanvas, MAX_LAYERS, newImage, newShape, newText, parseCanvas, removeLayer, snapMove, updateLayer } from "./canvas";

const OWN = "https://res.cloudinary.com/x/image/upload/scriptures/backgrounds/c/p.jpg";
const media = (u: unknown) => u === OWN;

describe("a canvas from outside", () => {
  it("keeps a picture's fit and effects, in range, and drops them with no picture", () => {
    const pic = "https://res.cloudinary.com/x/image/upload/scriptures/backgrounds/c/p.jpg";
    const own = (u: unknown) => u === pic;
    const bg = parseCanvas({ background: { color: "#000000", image: pic, fit: "tile", scale: 9, blur: -3, overlay: "#DD2121", dim: 0.5 } }, own).background;
    expect(bg).toEqual({ color: "#000000", image: pic, fit: "tile", scale: 4, overlay: "#dd2121", dim: 0.5 });
    expect(parseCanvas({ background: { color: "#000000", image: pic, fit: "sideways" } }, own).background.fit).toBeUndefined();
    expect(parseCanvas({ background: { color: "#000000", fit: "tile", scale: 2, blur: 4 } }, own).background).toEqual({ color: "#000000", dim: 0 });
    expect(parseCanvas({ layers: [{ type: "image", src: pic, fit: "actual" }] }, own).layers[0]).toMatchObject({ fit: "actual" });
  });
  it("keeps what it knows, in range", () => {
    const doc = parseCanvas(
      {
        background: { color: "#112233", dim: 5 },
        layers: [
          { type: "text", id: "a", text: "Welcome", x: 10, y: 20, w: 300, h: 100, size: 9999, weight: 650, color: "red", align: "right", rotation: 45, opacity: 2 },
          { type: "shape", id: "b", shape: "ellipse", fill: "#AABBCC" },
          { type: "nonsense" },
        ],
      },
      media,
    );
    // The overlay can be solid: up to 1.
    expect(doc.background).toEqual({ color: "#112233", dim: 1 });
    expect(doc.layers).toHaveLength(2);
    const t = doc.layers[0];
    expect(t).toMatchObject({ type: "text", text: "Welcome", size: 600, weight: 700, color: "#ffffff", align: "right", rotation: 45, opacity: 1 });
    expect(doc.layers[1]).toMatchObject({ type: "shape", shape: "ellipse", fill: "#aabbcc" });
  });

  it("drops pictures that aren't this app's own", () => {
    const doc = parseCanvas({ background: { image: "https://evil.example/x.jpg" }, layers: [{ type: "image", src: "https://evil.example/x.jpg" }, { type: "image", src: OWN }] }, media);
    expect(doc.background.image).toBeUndefined();
    expect(doc.layers.map((l) => l.type === "image" && l.src)).toEqual([OWN]);
  });

  it("gives every layer its own id, and stops at the most a page holds", () => {
    const doc = parseCanvas({ layers: Array.from({ length: MAX_LAYERS + 10 }, () => ({ type: "shape", id: "same" })) }, media);
    expect(doc.layers).toHaveLength(MAX_LAYERS);
    expect(new Set(doc.layers.map((l) => l.id)).size).toBe(MAX_LAYERS);
  });

  it("reads nothing as an empty black page", () => {
    expect(parseCanvas(null, media)).toEqual({ v: 1, background: { color: "#000000", dim: 0 }, layers: [] });
  });

  it("reads back what it wrote", () => {
    const doc = addLayer(addLayer(emptyCanvas(), newShape("rect")), newImage(OWN, 800, 600, "p"));
    expect(parseCanvas(JSON.parse(JSON.stringify(doc)), media)).toEqual(doc);
  });
});

describe("changing a page", () => {
  const a = newText({ id: "a" });
  const b = newShape("rect");
  b.id = "b";
  const c = newShape("ellipse");
  c.id = "c";
  const doc: CanvasDoc = { v: 1, background: { color: "#000000", dim: 0 }, layers: [a, b, c] };
  const order = (d: CanvasDoc) => d.layers.map((l) => l.id).join("");

  it("arranges layers over and under each other", () => {
    expect(order(arrange(doc, "a", "front"))).toBe("bca");
    expect(order(arrange(doc, "c", "back"))).toBe("cab");
    expect(order(arrange(doc, "a", "forward"))).toBe("bac");
    expect(order(arrange(doc, "a", "backward"))).toBe("abc");
    expect(order(arrange(doc, "c", "forward"))).toBe("abc");
  });

  it("updates, removes and duplicates", () => {
    expect(updateLayer(doc, "b", { x: 5 }).layers[1].x).toBe(5);
    expect(order(removeLayer(doc, "b"))).toBe("ac");
    const d = duplicateLayer(doc, "a");
    expect(d.doc.layers).toHaveLength(4);
    expect(d.doc.layers[1]).toMatchObject({ id: d.id, x: a.x + 40, type: "text" });
  });

  it("names a page by its words, top first", () => {
    expect(canvasWords({ ...doc, layers: [newText({ text: "Below" }), newText({ text: "Above" })] })).toBe("Above · Below");
    expect(canvasPictures({ ...doc, background: { color: "#000000", dim: 0, image: OWN } })).toEqual([OWN]);
  });

  it("makes a picture keep its shape inside the page", () => {
    const tall = newImage(OWN, 1000, 4000);
    expect(tall.h).toBeCloseTo(756);
    expect(tall.w / tall.h).toBeCloseTo(0.25);
  });
});

describe("snapping", () => {
  it("brings a box's centre onto the page's centre line", () => {
    const s = snapMove({ x: CANVAS_W / 2 - 105, y: 300, w: 200, h: 100 }, []);
    expect(s.x).toBe(CANVAS_W / 2 - 100);
    expect(s.guides.v).toEqual([CANVAS_W / 2]);
  });
  it("lines a box up with another layer's edge, and leaves a far one alone", () => {
    expect(snapMove({ x: 507, y: 900, w: 100, h: 50 }, [{ x: 500, y: 0, w: 300, h: 300 }]).x).toBe(500);
    expect(snapMove({ x: 700.5, y: 333, w: 10, h: 10 }, []).x).toBe(700.5);
  });
});

describe("a page's uploaded pictures", () => {
  it("names the background's and each picture layer's file, once each", () => {
    const raw = {
      background: { image: OWN, public_id: "scriptures/backgrounds/c/bg" },
      layers: [
        { type: "image", src: OWN, public_id: "scriptures/backgrounds/c/a" },
        { type: "image", src: OWN, public_id: "scriptures/backgrounds/c/a" },
        { type: "text", public_id: "not-a-picture" },
        { type: "image", src: OWN },
      ],
    };
    expect(canvasFileIds(raw)).toEqual(["scriptures/backgrounds/c/bg", "scriptures/backgrounds/c/a"]);
    expect(canvasFileIds(null)).toEqual([]);
    expect(canvasFileIds({ background: { public_id: "x" } })).toEqual([]);
  });
});

describe("a countdown on the page", () => {
  it("is read safely, keeping a moment near now and dropping a far one", () => {
    const now = Date.now();
    const doc = parseCanvas({ layers: [{ type: "countdown", mode: "in", minutes: 9999, time: "25:99", after: "Welcome", until: now + 60_000 }, { type: "countdown", until: now + 30 * 86_400_000 }] }, () => false);
    expect(doc.layers[0]).toMatchObject({ type: "countdown", mode: "in", minutes: 600, time: "09:00", after: "Welcome", until: now + 60_000 });
    expect(doc.layers[1]).not.toHaveProperty("until");
  });
  it("is given the moment it counts to as the page goes up, and nothing else changes", () => {
    const [words, timer] = countdownWithWords();
    const doc: CanvasDoc = { v: 1, background: { color: "#000000", dim: 0 }, layers: [words, timer] };
    const up = resolveCountdowns(doc, 1000, (l, now) => now + l.minutes * 60_000);
    expect(up.layers[1]).toMatchObject({ type: "countdown", until: 1000 + 10 * 60_000 });
    expect(up.layers[0]).toBe(words);
    const plain: CanvasDoc = { ...doc, layers: [words] };
    expect(resolveCountdowns(plain, 1000, () => 0)).toBe(plain);
  });
  it("starts as a countdown slide looks: its words above, the time large", () => {
    const [words, timer] = countdownWithWords();
    expect(words).toMatchObject({ type: "text", text: "Service starts in", color: "#1ed760" });
    expect(timer).toMatchObject({ type: "countdown", mode: "at", time: "09:00", size: 300 });
    expect(timer).not.toHaveProperty("text");
  });
});

describe("speaker notes and transitions", () => {
  it("keeps notes for the console and never sends them to a screen", () => {
    const doc = parseCanvas({ notes: "Mention the youth camp sign-up", layers: [] }, () => false);
    expect(doc.notes).toBe("Mention the youth camp sign-up");
    expect(forScreens(doc)).not.toHaveProperty("notes");
    expect(doc.notes).toBe("Mention the youth camp sign-up");
    expect(parseCanvas({ notes: "   " }, () => false)).not.toHaveProperty("notes");
  });
  it("reads a transition, putting anything unknown back to a medium fade", () => {
    expect(parseCanvas({ transition: { effect: "wipe", speed: "slow" } }, () => false).transition).toEqual({ effect: "wipe", speed: "slow" });
    expect(parseCanvas({ transition: { effect: "explode", speed: 9 } }, () => false).transition).toEqual(DEFAULT_TRANSITION);
    expect(parseCanvas({}, () => false)).not.toHaveProperty("transition");
  });
  it("starts a new page light, with dark words", () => {
    expect(emptyCanvas().background.color).toBe("#ffffff");
    expect(newText().color).toBe("#111111");
    expect(hasContent(emptyCanvas())).toBe(false);
    expect(hasContent({ ...emptyCanvas(), notes: "x" })).toBe(true);
  });
});

describe("a video on the page (an imported PowerPoint's)", () => {
  const own = (u: unknown): u is string => typeof u === "string" && u.startsWith("https://res.cloudinary.com/own/");
  const video = { id: "v", type: "video", x: 0, y: 0, w: 960, h: 540, rotation: 0, opacity: 1, src: "https://res.cloudinary.com/own/video/upload/q_auto/c/v.mp4", poster: "https://res.cloudinary.com/own/video/upload/so_0/c/v.jpg", public_id: "c/v", play: 2, at: 300, loops: true, muted: false };
  it("only the church's own, as an .mp4; its click and wait in range; its file named for deleting as a video", () => {
    const doc = parseCanvas({ v: 1, layers: [video, { ...video, id: "w", src: "https://evil.example/v.mp4" }, { ...video, id: "x", src: "https://res.cloudinary.com/own/video/upload/c/v.mov" }, { ...video, id: "y", play: 999, at: -5 }] }, own);
    expect(doc.layers.map((l) => l.id)).toEqual(["v", "y"]);
    expect(doc.layers[0]).toMatchObject({ type: "video", play: 2, at: 300, loops: true, muted: false, poster: video.poster });
    expect(doc.layers[1]).toMatchObject({ play: 60, at: 0 });
    expect(canvasFileIds({ layers: [video] })).toEqual(["c/v"]);
    expect(canvasVideoIds({ layers: [video, { type: "image", public_id: "c/p" }] })).toEqual(["c/v"]);
  });
});
