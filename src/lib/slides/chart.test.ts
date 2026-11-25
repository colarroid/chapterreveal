import { describe, expect, it } from "vitest";
import { CHART_KINDS, CHART_PALETTE, drawChart, formatValue, MAX_POINTS, niceMax, type ChartSpec } from "./chart";
import { newChart, parseCanvas } from "./canvas";

const spec = (over: Partial<ChartSpec> = {}): ChartSpec => ({
  kind: "column",
  points: [
    { label: "Jan", value: 120 },
    { label: "Feb", value: 150 },
    { label: "Mar", value: 135 },
  ],
  title: "Attendance",
  color: "#ffffff",
  palette: CHART_PALETTE,
  family: "Inter",
  showValues: true,
  prefix: "",
  suffix: "",
  ...over,
});

describe("formatValue", () => {
  it("groups thousands and adds the church's prefix and suffix", () => {
    expect(formatValue(3_200_000, "₦")).toBe("₦3,200,000");
    expect(formatValue(64, "", "%")).toBe("64%");
    expect(formatValue(2.5)).toBe("2.5");
    expect(formatValue(-1500, "$")).toBe("-$1,500");
  });
});

describe("niceMax", () => {
  it("rounds an axis's top up to a round number", () => {
    expect(niceMax(150)).toBe(150);
    expect(niceMax(180)).toBe(200);
    expect(niceMax(230)).toBe(250);
    expect(niceMax(320)).toBe(400);
    expect(niceMax(4_100_000)).toBe(5_000_000);
    expect(niceMax(0)).toBe(1);
  });
});

describe("drawChart", () => {
  for (const kind of CHART_KINDS) {
    it(`draws a ${kind} chart inside its box, with its labels`, () => {
      const shapes = drawChart(spec({ kind, ...(kind === "progress" && { points: [{ label: "Raised", value: 3_200_000 }, { label: "Goal", value: 5_000_000 }] }) }), 1400, 760);
      expect(shapes.length).toBeGreaterThan(3);
      for (const s of shapes) {
        if (s.k === "rect") {
          expect(s.x).toBeGreaterThanOrEqual(-0.5);
          expect(s.x + s.w).toBeLessThanOrEqual(1400.5);
          expect(s.y + s.h).toBeLessThanOrEqual(760.5);
        }
        if (s.k === "text") expect(s.y).toBeLessThanOrEqual(760);
      }
      const words = shapes.filter((s) => s.k === "text").map((s) => (s as { text: string }).text).join(" | ");
      expect(words).toContain("Attendance");
      if (kind === "progress") expect(words).toContain("64%");
      else expect(words).toContain("Feb");
    });
  }

  it("columns stand on the same line, the tallest for the biggest figure", () => {
    const bars = drawChart(spec({ title: "" }), 1200, 600).filter((s) => s.k === "rect") as { y: number; h: number }[];
    expect(bars).toHaveLength(3);
    expect(new Set(bars.map((b) => Math.round(b.y + b.h))).size).toBe(1);
    expect(bars[1].h).toBeGreaterThan(bars[2].h);
    expect(bars[2].h).toBeGreaterThan(bars[0].h);
  });

  it("a pie's slices share the circle by their figures", () => {
    const shapes = drawChart(spec({ kind: "pie", points: [{ label: "Tithes", value: 75 }, { label: "Offering", value: 25 }] }), 1400, 760);
    const words = shapes.filter((s) => s.k === "text").map((s) => (s as { text: string }).text);
    expect(words).toContain("Tithes  ·  75%");
    expect(words).toContain("Offering  ·  25%");
    // Amounts: the figure as well.
    const money = drawChart(spec({ kind: "pie", prefix: "₦", points: [{ label: "Tithes", value: 3000 }, { label: "Offering", value: 1000 }] }), 1400, 760);
    expect(money.some((x) => x.k === "text" && x.text === "Tithes  ·  ₦3,000  ·  75%")).toBe(true);
  });

  it("nothing to draw but the title with no figures", () => {
    expect(drawChart(spec({ points: [] }), 1400, 760)).toHaveLength(1);
  });
});

describe("a chart on the page, as stored", () => {
  it("keeps a chart, and only what it may hold", () => {
    const chart = { ...newChart(), points: Array.from({ length: 20 }, (_, i) => ({ label: `L${i}`, value: i })), palette: ["#ff0000", "url(x)", "#00ff00"], prefix: "₦", kind: "pie" };
    const doc = parseCanvas({ layers: [chart] }, () => true);
    const l = doc.layers[0];
    expect(l.type).toBe("chart");
    if (l.type !== "chart") return;
    expect(l.kind).toBe("pie");
    expect(l.points).toHaveLength(MAX_POINTS);
    expect(l.palette).toEqual(["#ff0000", "#00ff00"]);
    expect(l.prefix).toBe("₦");
  });
  it("an unknown kind is a column chart", () => {
    const l = parseCanvas({ layers: [{ ...newChart(), kind: "radar" }] }, () => true).layers[0];
    expect(l.type === "chart" && l.kind).toBe("column");
  });
});
