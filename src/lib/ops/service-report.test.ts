import { describe, expect, it } from "vitest";
import { scoreServices, type DecisionRow, type PointRow, type ServiceRow, type VerseRow } from "./service-report";

const start = "2026-11-19T17:38:00.000Z";
const at = (min: number, sec = 0) => new Date(new Date(start).getTime() + min * 60_000 + sec * 1000).toISOString();
const service: ServiceRow = { id: "s1", church: "City of Christ Arepo", started_at: start, ended_at: at(100), audio_seconds: 98 * 60 };
const auto = (label: string, min: number, sec: number): VerseRow => ({ service_id: "s1", label, shown_at: at(min, sec), source: "detected", to_screen_ms: 300 });

describe("the daily service report", () => {
  it("finds what churches would notice going wrong (City of Christ, 2026-11-19)", () => {
    const verses: VerseRow[] = [
      auto("Matthew 3:16", 16, 41),
      auto("Matthew 3:16-17", 16, 43), // widened: fine
      auto("Matthew 3:10-17", 16, 44), // the one meant: 3:16-17 flashed up
      auto("Acts 5:3-42", 33, 34),
      auto("Acts 5:3-4", 33, 35),
      { service_id: "s1", label: "Hebrews 4:15", shown_at: at(86, 46), source: "search", to_screen_ms: null },
    ];
    const decisions: DecisionRow[] = [
      { service_id: "s1", at: at(29, 30), ref: "Ephesians 4:30", outcome: "corrected", reason: "1 Corinthians 12:11", heard: null },
      { service_id: "s1", at: at(43, 0), ref: "Isaiah 6:1-4", outcome: "preview", reason: "Live was off", heard: null },
    ];
    const points: PointRow[] = [{ service_id: "s1", at: at(25, 22), kind: "titled", label: "Point 1", title: null, sure: false, why: "AI took too long" }];
    const [r] = scoreServices([service], verses, decisions, points, {}, Date.now());
    expect(r.auto).toBe(5);
    expect(r.speedMs).toBe(300);
    expect(r.operator).toBe(1);
    expect(r.issues.map((i) => i.what)).toEqual([
      "Matthew 3:16-17 flashed up, then Matthew 3:10-17",
      "Point 1: no title (AI took too long)",
      "Auto put up Ephesians 4:30; the operator replaced it with 1 Corinthians 12:11",
      "Acts 5:3-42 flashed up, then Acts 5:3-4",
      "Isaiah 6:1-4 heard while Live was off: in the preview only",
    ]);
  });

  it("leaves out tests, and notes a service left listening", () => {
    const test: ServiceRow = { ...service, id: "t", audio_seconds: 120 };
    const open: ServiceRow = { ...service, id: "o", ended_at: null };
    const scores = scoreServices([test, open], [], [], [], { o: at(60) }, new Date(at(60)).getTime() + 3 * 3600_000);
    expect(scores.map((s) => s.id)).toEqual(["o"]);
    expect(scores[0].issues[0].what).toBe("Left listening: the service was never ended");
  });

  it("lists a verse Auto was slow to put up", () => {
    const slow: VerseRow = { service_id: "s1", label: "John 3:16", shown_at: at(10), source: "detected", to_screen_ms: 2300 };
    const [r] = scoreServices([service], [slow], [], [], {}, Date.now());
    expect(r.issues.map((i) => i.what)).toEqual(["John 3:16 took 2.3 s from the words to the screen"]);
  });

  it("lists a console that kept freezing, not one that ran smoothly", () => {
    const smooth = scoreServices([{ ...service, ui_stalls: { over100: 40, over250: 3, over1000: 0, worst_ms: 400 } }], [], [], [], {}, Date.now());
    expect(smooth[0].issues).toEqual([]);
    const [r] = scoreServices([{ ...service, ui_stalls: { over100: 60, over250: 12, over1000: 1, worst_ms: 1400 } }], [], [], [], {}, Date.now());
    expect(r.issues.map((i) => i.what)).toEqual(["The console froze 12 times for a quarter second or more (1 over a second, the longest 1.4 s): a slow laptop or too much open on it"]);
  });

  it("lists what wasn't heard, verses searched by hand, and a verse named but not read (Sunday 2026-11-22)", () => {
    const gaps = [{ service_id: "s1", started_at: at(8), ended_at: at(18), reason: "connection", detail: "the computer was offline (40 tries)" }, { service_id: "s1", started_at: at(30), ended_at: at(30, 20), reason: "connection" }];
    const line = (min: number, text: string, seq: number) => ({ service_id: "s1", seq, text, created_at: at(min) });
    const lines = [line(1, "Good morning church.", 1), line(20, "Let's read Psalms one one nine.", 2), line(20.5, "John, the fifth and twentieth part of the chapter verse, amen", 3), line(21, "Praise God.", 4), line(99, "Amen.", 5)];
    const verses: VerseRow[] = [{ service_id: "s1", label: "Psalm 119:103", shown_at: at(20, 30), source: "search", to_screen_ms: null }];
    const [r] = scoreServices([service], verses, [], [], {}, Date.now(), { gaps, lines });
    const what = r.issues.map((i) => i.what);
    expect(what).toContain("Not hearing from 17:46 to 17:56 UTC (10 min): the connection dropped (the computer was offline (40 tries))");
    expect(what.some((w) => w.startsWith("Nothing transcribed from 17:39 to 17:58 UTC"))).toBe(true);
    expect(what).toContain('Operator searched for Psalm 119:103. Just before: "Let\'s read Psalms one one nine. John, the fifth and twentieth part of the chapter verse, amen"');
    expect(what).toContain('Heard, but read as no verse: "John, the fifth and twentieth part of the chapter verse, amen"');
    // A gap under a minute isn't listed.
    expect(what.some((w) => w.includes("17:68"))).toBe(false);
    expect(what.filter((w) => w.startsWith("Not hearing"))).toHaveLength(1);
  });
});
