import { describe, expect, it } from "vitest";
import { ChatterWatch, churchLine } from "./chatter";

const MIN = 60_000;
/** Lines heard one every `every` ms from `start` for `mins` minutes. */
function hear(w: ChatterWatch, start: number, mins: number, text: (i: number) => string, every = 20_000) {
  let t = start;
  for (let i = 0; t < start + mins * MIN; i++, t += every) w.line(text(i), t);
  return t;
}

describe("talk that isn't a service", () => {
  it("half an hour of chat after the service (RCCG LP70, 2026-12-06): it's talk", () => {
    const w = new ChatterWatch(0);
    const end = hear(w, 0, 35, (i) => (i === 10 ? "Oh my God, that's funny." : "Makeup be more expensive? Is very expensive."));
    expect(w.chatter(end)).toBe(true);
  });

  it("a sermon, announcements or a break with a few church words in it: still a service", () => {
    const w = new ChatterWatch(0);
    const end = hear(w, 0, 35, (i) => (i % 25 === 0 ? "Let us pray." : i % 25 === 12 ? "Praise the Lord." : "The car park will be closed next week."));
    expect(w.chatter(end)).toBe(false);
  });

  it("not before half an hour of listening, nor in a quiet room, and judged afresh after Keep listening", () => {
    const w = new ChatterWatch(0);
    expect(w.chatter(hear(w, 0, 20, () => "how far, how body"))).toBe(false);
    // A few lines only: quiet, not talk.
    const q = new ChatterWatch(0);
    expect(q.chatter(hear(q, 0, 40, () => "hello?", 5 * MIN))).toBe(false);
    const k = new ChatterWatch(0);
    const t = hear(k, 0, 35, () => "how far, how body");
    expect(k.chatter(t)).toBe(true);
    k.keep(t);
    expect(k.chatter(hear(k, t, 20, () => "how far, how body"))).toBe(false);
  });

  it("something put on the screen, or a microphone that hardly hears: never talk (Harvesting Faith, 2026-12-25)", () => {
    // The Christmas service as heard: scraps of a few words, while the operator put verses up by hand.
    const scraps = new ChatterWatch(0);
    expect(scraps.chatter(hear(scraps, 0, 40, () => "wise men and", 50_000))).toBe(false);
    const w = new ChatterWatch(0);
    const t = hear(w, 0, 35, () => "Makeup be more expensive? Is very expensive.");
    expect(w.chatter(t)).toBe(true);
    w.shown(t - 5 * MIN);
    expect(w.chatter(t)).toBe(false);
    // Nothing put up for half an hour, and still talk.
    expect(w.chatter(hear(w, t, 30, () => "Makeup be more expensive? Is very expensive."))).toBe(true);
  });

  it("knows a service's words", () => {
    expect(["In Jesus' name.", "Turn to Romans chapter 8", "We give you glory", "Let's pray", "Bless the Lord"].every(churchLine)).toBe(true);
    expect(["Is very expensive", "He's going to Dortmund", "Leave it like that. Just swipe."].some(churchLine)).toBe(false);
  });
});
