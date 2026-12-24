import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCanvas } from "./canvas";
import { HEARD_MOMENTS } from "./moments";
import { hasExampleWords, partNamed, slidesByPart, wordsOnPage, type PartSlide } from "./parts";
import { adoptable, YOUR_CHURCH } from "./templates";

describe("the part a name is about", () => {
  it.each([
    ["Tithes & Offerings", "offering"],
    ["Tithes & Offering;", "offering"],
    ["Benevolence-Offering", "offering"],
    ["OFFERINGS", "offering"],
    ["giving", "offering"],
    ["How to give", "offering"],
    ["Seed - Copy", "offering"],
    ["FIRST TIMERS copy copy", "first_timers"],
    ["Welcome, first timers!", "first_timers"],
    ["First time here?", "first_timers"],
    ["CELEBRANT(S)", "birthdays"],
    ["Happy birthday Ada", "birthdays"],
    ["Closing Prayers.", "closing"],
    ["Go in peace", "closing"],
    ["prayer points", "prayer"],
    ["Let us pray", "prayer"],
    ["Announcements, 24 December", "announcements"],
    ["Sunday announcements for December", "announcements"],
    ["Welcome to Hope Chapel", "welcome"],
    ["WELCOME", "welcome"],
  ] as const)("%s", (name, part) => expect(partNamed(name)).toBe(part));

  it.each(["The prayer of faith", "Giving thanks in all things", "Abel's offering", "Welcome Holy Spirit", "Untitled 01", "IMG-20200101-WA0001", "", "Sunday service", "Thanksgiving", "The visitors from the east", "Closing the door on sin", "Seed time and harvest"])("not: %s", (name) => expect(partNamed(name)).toBeNull());
});

describe("a church's slides by part", () => {
  const s = (id: string, deck_id: string, title: string, over: Partial<PartSlide> = {}): PartSlide => ({ id, deck_id, title, position: 0, updated_at: "2026-12-01T00:00:00Z", ...over });
  const ids = (m: Map<string, PartSlide[]>, part: string) => m.get(part)?.map((x) => x.id);

  it("finds them by slide, and by presentation when the slides have no names", () => {
    const got = slidesByPart(
      [
        { id: "a", name: "Sunday service" },
        { id: "g", name: "giving" },
      ],
      [s("w", "a", "Welcome to church"), s("x", "a", "The prayer of faith"), s("f", "a", "First timers"), s("g2", "g", "IMG 2", { position: 2 }), s("g1", "g", "IMG 1", { position: 1 })],
    );
    expect(ids(got, "welcome")).toEqual(["w"]);
    expect(ids(got, "first_timers")).toEqual(["f"]);
    expect(ids(got, "offering")).toEqual(["g1", "g2"]);
    expect(got.has("prayer")).toBe(false);
  });

  it("a presentation named for it comes whole, unnamed pictures and all", () => {
    const got = slidesByPart([{ id: "o", name: "OFFERINGS" }], [s("1", "o", "Benevolence-Offering"), s("2", "o", "IMG-0009", { position: 1 }), s("3", "o", "Seed - Copy", { position: 2 }), s("4", "o", "First timers", { position: 3 })]);
    expect(ids(got, "offering")).toEqual(["1", "2", "3"]);
    expect(ids(got, "first_timers")).toEqual(["4"]);
  });

  it("this week's announcements, not the ones put away", () => {
    const decks = [
      { id: "old", name: "Announcement old" },
      { id: "nov", name: "Announcements November" },
      { id: "dec", name: "Announcements December" },
    ];
    const old = [s("verse", "old", "Untitled 4", { updated_at: "2026-12-20T00:00:00Z" }), s("ft", "old", "FIRST TIMERS")];
    expect(ids(slidesByPart(decks, [...old, s("n", "nov", "Choir"), s("d", "dec", "Vigil", { updated_at: "2026-12-19T00:00:00Z" })]), "announcements")).toEqual(["d"]);
    // Put away, its verses aren't offered as announcements; a slide that says what it's for still is.
    const only = slidesByPart(decks, old);
    expect(only.has("announcements")).toBe(false);
    expect(ids(only, "first_timers")).toEqual(["ft"]);
  });

  it("what's set by hand wins, and one set to nothing is never offered", () => {
    const decks = [{ id: "a", name: "Offerings" }];
    const slides = [s("1", "a", "Offering"), s("2", "a", "IMG", { moment: "offering" }), s("3", "a", "First timers", { moment: "none" })];
    const got = slidesByPart(decks, slides);
    expect(ids(got, "offering")).toEqual(["2"]);
    expect(got.has("first_timers")).toBe(false);
  });

  it("one never named, by its biggest words", () => {
    expect(ids(slidesByPart([{ id: "a", name: "Sunday" }], [s("1", "a", "Untitled 01")], () => "Offering time"), "offering")).toEqual(["1"]);
  });
});

describe("the Every service templates (migration 0131)", () => {
  const sql = readFileSync("supabase/migrations/0131_every_service_templates.sql", "utf8");
  const sets = [...sql.matchAll(/\$tpl\$(.+?)\$tpl\$/g)].map((m) => JSON.parse(m[1]) as { title: string; canvas: unknown }[]);

  it("four of them, each with a slide for every part", () => {
    expect(sets).toHaveLength(4);
    for (const set of sets) expect(set.map((s) => partNamed(s.title))).toEqual([...HEARD_MOMENTS]);
  });

  it("not offered while they still say the template's own words", () => {
    for (const set of sets) expect(set.filter((s) => hasExampleWords(s.canvas)).map((s) => partNamed(s.title))).toEqual(["offering", "announcements", "birthdays"]);
  });

  it("a church's copy has its own name", () => {
    const text = JSON.stringify(sets[0].map((s) => adoptable(parseCanvas(s.canvas, () => false), "Hope Chapel")));
    expect(text).toContain("Hope Chapel");
    expect(text).not.toContain(YOUR_CHURCH);
  });
});

describe("the biggest words on a page", () => {
  it("its own, or an imported presentation's", () => {
    expect(wordsOnPage({ layers: [{ type: "text", text: "Hope Chapel", size: 40 }, { type: "text", text: "Offering\ntime", size: 200 }] })).toBe("Offering time");
    expect(wordsOnPage({ layers: [{ type: "html", words: true, w: 900, nw: 900, html: '<p style="font-size: 90px">Tithes &amp; <b>Offering</b></p>' }, { type: "html", words: true, w: 900, nw: 900, html: '<p style="font-size:20px">Join us</p>' }] })).toBe("Tithes & Offering");
    expect(wordsOnPage(null)).toBe("");
  });
});
