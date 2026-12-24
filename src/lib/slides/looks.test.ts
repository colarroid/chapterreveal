import { describe, expect, it } from "vitest";
import { LOOK_KEYS, newText, pageFill, parseCanvas, type TextLayer } from "./canvas";
import { buildSlide, redraw, saidOf, type Said } from "./looks";

const SAID: Said[] = [
  { kind: "event", title: "Crossover night", day: "Thursday 31 December", time: "10:00 pm", line: "Main auditorium" },
  { kind: "event", title: "Workers' meeting", day: "", time: "8:00 am", line: "" },
  { kind: "event", title: "Baby dedication", day: "Sunday", time: "", line: "" },
  { kind: "say", title: "Welcome home", line: "Hope Chapel" },
  { kind: "names", title: "Happy birthday", names: ["Tolu Adeyemi", "Emeka Obi"] },
  { kind: "give", title: "Offering", line: "Our church", accounts: [1, 2, 3].map((n) => ({ label: `Fund ${n}`, number: `012345678${n}` })) },
];

describe("slides made from words", () => {
  it("reads back what each says, in every look, once saved and loaded", () => {
    for (const look of LOOK_KEYS)
      for (const s of SAID) {
        const doc = parseCanvas(JSON.parse(JSON.stringify(buildSlide(s, look, "offering"))), () => false);
        expect(saidOf(doc)).toEqual(s);
        expect(doc.made).toEqual({ kind: s.kind, look, moment: "offering" });
      }
  });

  it("keeps every word on the page", () => {
    for (const look of LOOK_KEYS)
      for (const s of SAID)
        for (const l of buildSlide(s, look).layers.filter((x) => x.type === "text")) {
          expect(l.x).toBeGreaterThanOrEqual(0);
          expect(l.y).toBeGreaterThanOrEqual(0);
          expect(l.x + l.w).toBeLessThanOrEqual(1920);
          expect(l.y + l.h).toBeLessThanOrEqual(1080);
        }
  });

  it("changes look with words changed, and things added, by hand kept", () => {
    const doc = buildSlide(SAID[0], "dawn", "announcements");
    (doc.layers.find((l) => l.role === "title") as TextLayer).text = "Watch night";
    doc.layers.push(newText({ text: "Bring a friend" }));
    doc.notes = "Pause here";
    const next = redraw(doc, { look: "ink" });
    expect(saidOf(next)).toMatchObject({ title: "Watch night", time: "10:00 pm" });
    expect(next.layers.some((l) => l.type === "text" && l.text === "Bring a friend")).toBe(true);
    expect(next.layers.filter((l) => l.role === "title")).toHaveLength(1);
    expect(next).toMatchObject({ notes: "Pause here", made: { look: "ink", moment: "announcements" } });
    expect(next.background.gradient).toBeUndefined();
    // Again: nothing piles up.
    expect(redraw(redraw(next, { look: "linen" }), { look: "ink" }).layers).toHaveLength(next.layers.length);
  });

  it("keeps a picture put behind it", () => {
    const doc = buildSlide(SAID[3], "palm");
    doc.background.image = "https://example.com/a.jpg";
    expect(redraw(doc, { look: "dawn" }).background.image).toBe("https://example.com/a.jpg");
  });

  it("only a slide made here is changed", () => {
    const doc = parseCanvas({ layers: [newText()] }, () => false);
    expect(saidOf(doc)).toBeNull();
    expect(redraw(doc, { look: "ink" })).toBe(doc);
  });
});

describe("gradients", () => {
  it("lets only plain colours and numbers through", () => {
    const read = (gradient: unknown) => parseCanvas({ background: { color: "#111111", gradient }, layers: [] }, () => false).background;
    expect(read({ stops: [{ color: "red;}", at: 0 }, { color: "#ffffff", at: 100 }] }).gradient).toBeUndefined();
    expect(pageFill(read({ angle: "9deg", stops: [{ color: "#ffffff", at: -5 }, { color: "#000000", at: "x" }] }))).toBe("linear-gradient(180deg, #ffffff 0%, #000000 0%)");
    expect(pageFill(read(null))).toBe("#111111");
  });
});
