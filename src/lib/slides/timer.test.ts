import { describe, expect, it } from "vitest";
import { formatClock, formatRemaining, parseTimer, serializeTimer, timerUntil } from "./timer";

describe("countdown slides", () => {
  it("reads settings back, and falls back to the default for anything odd", () => {
    const t = parseTimer(serializeTimer({ mode: "at", time: "18:30", minutes: 5, message: "Starts in", after: "Welcome" }));
    expect(t).toEqual({ mode: "at", time: "18:30", minutes: 5, message: "Starts in", after: "Welcome" });
    expect(parseTimer("not json").time).toBe("09:00");
    expect(parseTimer(JSON.stringify({ mode: "in", minutes: 9999, time: "25:99" })).minutes).toBe(10);
    expect(parseTimer("").mode).toBe("at");
  });

  it("counts to today's time, or tomorrow's once today's is well past", () => {
    const now = new Date(2026, 9, 25, 8, 30).getTime(); // Sunday 8:30
    expect(new Date(timerUntil({ mode: "at", time: "09:00", minutes: 1, message: "", after: "" }, now)).getHours()).toBe(9);
    expect(timerUntil({ mode: "at", time: "09:00", minutes: 1, message: "", after: "" }, now) - now).toBe(30 * 60_000);
    // 9:00 at 9:20: ten minutes ago, still today (the slide shows its "after" words).
    const late = new Date(2026, 9, 25, 9, 20).getTime();
    expect(timerUntil({ mode: "at", time: "09:00", minutes: 1, message: "", after: "" }, late)).toBeLessThan(late);
    // 9:00 made on Saturday evening counts to Sunday.
    const saturday = new Date(2026, 9, 24, 20, 0).getTime();
    expect(new Date(timerUntil({ mode: "at", time: "09:00", minutes: 1, message: "", after: "" }, saturday)).getDate()).toBe(25);
    expect(timerUntil({ mode: "in", time: "09:00", minutes: 10, message: "", after: "" }, now)).toBe(now + 600_000);
  });

  it("writes the time left and the clock", () => {
    expect(formatRemaining(7_000)).toBe("0:07");
    expect(formatRemaining(9 * 60_000 + 41_000)).toBe("9:41");
    expect(formatRemaining(3_723_000)).toBe("1:02:03");
    expect(formatRemaining(-5000)).toBe("0:00");
    expect(formatClock(new Date(2026, 9, 25, 9, 41).getTime())).toBe("9:41 am");
  });
});

describe("a countdown counts as words on screen", () => {
  it("is drawn although it has no lines, unlike a cleared slide", async () => {
    const { hasWords } = await import("@/lib/scripture/bible");
    expect(hasWords({ kind: "countdown", label: "", translation: "", lines: [], until: 1 })).toBe(true);
    expect(hasWords({ kind: "clock", label: "", translation: "", lines: [] })).toBe(true);
    expect(hasWords({ kind: "text", label: "", translation: "", lines: [] })).toBe(false);
    expect(hasWords({ label: "John 3:16", translation: "KJV", lines: [{ verse: 16, text: "For God" }] })).toBe(true);
    expect(hasWords(null)).toBe(false);
  });
});
