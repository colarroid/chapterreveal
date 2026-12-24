import { describe, expect, it } from "vitest";
import { readWords, tidyDate, tidyTime } from "./write";

// Made-up announcements, written the ways churches write them.
const said = (t: string) => readWords(t).slides.map((s) => s.said);

describe("readWords", () => {
  it("reads a numbered list with a greeting and a heading", () => {
    expect(
      said(`Good morning church

ANNOUNCEMENTS

1. Midweek service holds this Wednesday, 6pm, main auditorium. Come with a friend.

2. Crossover night is Thursday 31st December, 10pm

3. Believers’ Class starts Sunday 10th January. Register at the information desk.

4. Happy birthday to Tolu Adeyemi and Emeka Obi

Offering: Hope Chapel, Your Bank 0123456789`),
    ).toEqual([
      { kind: "event", title: "Midweek service", day: "Wednesday", time: "6:00 pm", line: "Main auditorium. Come with a friend." },
      { kind: "event", title: "Crossover night", day: "Thursday 31 December", time: "10:00 pm", line: "" },
      { kind: "event", title: "Believers’ Class", day: "Sunday 10 January", time: "", line: "Register at the information desk" },
      { kind: "names", title: "Happy birthday", names: ["Tolu Adeyemi", "Emeka Obi"] },
      { kind: "give", title: "Offering", line: "Hope Chapel", accounts: [{ label: "Your Bank", number: "0123456789" }] },
    ]);
  });

  it("reads WhatsApp's bold, emoji and a line each for date, time and venue", () => {
    expect(
      said(`*WEEKLY ANNOUNCEMENTS*
Praise the Lord! 🙌

📌 *Workers' Meeting*
Date: Saturday, 9th January 2027
Time: 8:00am prompt
Venue: Church Hall

📌 *NIGHT OF WORSHIP*
🗓️ Friday 15 January
⏰ 10pm - 4am
📍 Main Auditorium

God bless you.`),
    ).toEqual([
      { kind: "event", title: "Workers' Meeting", day: "Saturday 9 January", time: "8:00 am", line: "Church Hall" },
      { kind: "event", title: "Night of worship", day: "Friday 15 January", time: "10:00 pm to 4:00 am", line: "Main Auditorium" },
    ]);
  });

  it("takes a line each when there are no marks or gaps", () => {
    expect(
      said(`Sunday service 8am and 10am every Sunday
Bible study every Tuesday 6:30pm online
Prayer meeting Fridays 7pm`),
    ).toEqual([
      { kind: "event", title: "Sunday service", day: "Every Sunday", time: "8:00 and 10:00 am", line: "" },
      { kind: "event", title: "Bible study", day: "Every Tuesday", time: "6:30 pm", line: "Online" },
      { kind: "event", title: "Prayer meeting", day: "Fridays", time: "7:00 pm", line: "" },
    ]);
  });

  it("puts accounts together and leaves phone numbers alone", () => {
    expect(
      said(`Tithes and Offerings
Account name: The Fountain Church
Your Bank 0123456789
Building project: Other Bank 1234567890

For counselling call 08031234567.`),
    ).toEqual([
      {
        kind: "give",
        title: "Tithes and Offerings",
        line: "The Fountain Church",
        accounts: [
          { label: "Your Bank", number: "0123456789" },
          { label: "Building project: Other Bank", number: "1234567890" },
        ],
      },
      { kind: "say", title: "For counselling call 08031234567", line: "" },
    ]);
  });

  it("reads a list of birthdays, dates and all", () => {
    expect(said("Birthdays this week:\nBro. Samuel Ade - 3rd\nSis. Grace Eze (5th)")).toEqual([{ kind: "names", title: "Happy birthday", names: ["Bro. Samuel Ade", "Sis. Grace Eze"] }]);
  });

  it("spreads a long list of names over slides", () => {
    const names = Array.from({ length: 13 }, (_, i) => `Ada ${"ABCDEFGHIJKLM"[i]}bi`);
    expect(said(`Happy birthday to:\n${names.join("\n")}`).map((s) => s.kind === "names" && s.names.length)).toEqual([10, 3]);
  });

  it("softens capitals and doesn't take a thanksgiving for a sign-off", () => {
    expect(said("THANKSGIVING SERVICE\nSUNDAY 3RD JANUARY 2027\n9AM\nCOME WITH YOUR FAMILY")).toEqual([{ kind: "event", title: "Thanksgiving service", day: "Sunday 3 January", time: "9:00 am", line: "Come with your family" }]);
  });

  it("keeps a day with no name with the one before", () => {
    expect(said("Service times\nSundays 9:00 am\nWednesdays 6:30 pm")).toEqual([{ kind: "event", title: "Service times", day: "Sundays", time: "9:00 am", line: "Wednesdays, 6:30 pm" }]);
  });

  it("makes nothing of nothing, or of a greeting", () => {
    for (const t of ["", "   \n\n", "hello", "Good morning church!", "ANNOUNCEMENTS\n"]) expect(said(t)).toEqual([]);
  });

  it("marks what it picked out, in place and never overlapping", () => {
    const t = "1. *Midweek service* holds this Wednesday, 6pm\n2. Give: Your Bank 0123456789";
    const { marks } = readWords(t);
    expect(marks.map((m) => t.slice(m.start, m.end))).toEqual(["this Wednesday", "6pm", "0123456789"]);
    marks.slice(1).forEach((m, i) => expect(m.start).toBeGreaterThanOrEqual(marks[i].end));
  });

  it("never fails on odd words, and stays quick on a long paste", () => {
    for (const t of ["1.", "***", "::::", "📌", "12/40/2026", "0123456789", "at", "Every", "- - -", "Date:"]) expect(() => readWords(t)).not.toThrow();
    const long = "Midweek service holds this Wednesday, 6pm and there is more to say about it here - ".repeat(300);
    const began = performance.now();
    readWords(long);
    readWords("a ".repeat(10_000));
    expect(performance.now() - began).toBeLessThan(1500);
  });
});

describe("dates and times", () => {
  it.each([
    ["Thurs 31st of dec", "Thursday 31 December"],
    ["January 4 - 24", "4 to 24 January"],
    ["24/01/2027", "24 January"],
    ["this coming Sunday", "Sunday"],
    ["every Wednesday", "Every Wednesday"],
  ])("%s", (a, b) => expect(tidyDate(a)).toBe(b));
  it.each([
    ["6pm", "6:00 pm"],
    ["6.30 PM", "6:30 pm"],
    ["5-7pm", "5:00 to 7:00 pm"],
    ["18:30", "6:30 pm"],
    ["12 noon", "12 noon"],
  ])("%s", (a, b) => expect(tidyTime(a)).toBe(b));
});

describe("a bank and whose account it is", () => {
  it("tells them apart whichever side of the number they're on", () => {
    const give = (t: string) => readWords(t).slides[0].said;
    expect(give("Building project giving\nGTBank 0123456789 Hope Chapel")).toMatchObject({ kind: "give", title: "Building project giving", line: "Hope Chapel", accounts: [{ label: "GTBank", number: "0123456789" }] });
    expect(give("Building project giving\nHope Chapel, 0123456789, Zenith Bank")).toMatchObject({ line: "Hope Chapel", accounts: [{ label: "Zenith Bank", number: "0123456789" }] });
  });
});
