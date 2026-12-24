import { describe, expect, it } from "vitest";
import { pageFill, parseCanvas } from "./canvas";
import { buildSlide, LOOK_KEYS, type Said } from "./looks";

const SAID: Said[] = [
  { kind: "event", title: "Crossover night", day: "Thursday 31 December", time: "10:00 pm", line: "Main auditorium" },
  { kind: "event", title: "Workers' meeting", day: "", time: "8:00 am", line: "" },
  { kind: "event", title: "Baby dedication", day: "Sunday", time: "", line: "" },
  { kind: "say", title: "Welcome home", line: "Hope Chapel" },
  { kind: "names", title: "Happy birthday", names: ["Tolu Adeyemi", "Emeka Obi"] },
  { kind: "give", title: "Offering", line: "Our church", accounts: [1, 2, 3].map((n) => ({ label: `Fund ${n}`, number: `012345678${n}` })) },
];
const wordsOf = (s: Said) => [s.title, ...("line" in s ? [s.line] : []), ...(s.kind === "event" ? [s.day, s.time] : s.kind === "names" ? s.names : s.kind === "give" ? s.accounts.flatMap((a) => [a.label, a.number]) : [])];

describe("slides made from words", () => {
  it("says every word, on the page, in every look, once saved and loaded", () => {
    for (const look of LOOK_KEYS)
      for (const s of SAID) {
        const doc = parseCanvas(JSON.parse(JSON.stringify(buildSlide(s, look))), () => false);
        const texts = doc.layers.flatMap((l) => (l.type === "text" ? [l] : []));
        for (const w of wordsOf(s)) expect(texts.some((l) => l.text.includes(w))).toBe(true);
        for (const l of texts) {
          expect(Math.min(l.x, l.y)).toBeGreaterThanOrEqual(0);
          expect(l.x + l.w).toBeLessThanOrEqual(1920);
          expect(l.y + l.h).toBeLessThanOrEqual(1080);
        }
      }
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
