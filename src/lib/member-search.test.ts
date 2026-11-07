import { describe, expect, it } from "vitest";
import { matchesSermon } from "./member-search";

const sermon = {
  title: "Strength for the Waiting Season",
  preacher: "Sample Preacher",
  overview: "How to trust God when the answer is slow.",
  service_name: "Sunday Service",
  church_name: "Sample Church",
  preached_at: "2026-11-01T12:00:00.000Z",
};

describe("matchesSermon", () => {
  it("shows everything with nothing typed", () => {
    expect(matchesSermon(sermon, "   ")).toBe(true);
  });

  it("finds a title, a preacher or a word in the overview, whatever the capitals", () => {
    expect(matchesSermon(sermon, "WAITING")).toBe(true);
    expect(matchesSermon(sermon, "sample preacher")).toBe(true);
    expect(matchesSermon(sermon, "trust")).toBe(true);
  });

  it("wants every word, in any order", () => {
    expect(matchesSermon(sermon, "season strength")).toBe(true);
    expect(matchesSermon(sermon, "strength healing")).toBe(false);
  });

  it("finds a year", () => {
    expect(matchesSermon(sermon, "2026")).toBe(true);
  });

  it("does without a preacher", () => {
    expect(matchesSermon({ ...sermon, preacher: null }, "waiting")).toBe(true);
  });
});
