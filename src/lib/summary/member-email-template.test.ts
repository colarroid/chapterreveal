import { describe, expect, it } from "vitest";
import { memberSermonEmail, memberSermonsEmail, shortOverview } from "./member-email-template";

const base = {
  churchName: "Sample Church",
  firstName: "Sam",
  title: "Strength for the Waiting Season",
  preacher: "Sample Preacher",
  overview: "A short overview.",
  preachedAt: "2026-11-01T09:00:00.000Z",
  readUrl: "https://reedark.com/companion/1",
  stopUrl: "https://reedark.com/api/members/unsubscribe?u=1&t=2",
};

describe("memberSermonEmail", () => {
  it("names the church and sermon, and links to both the sermon and the way out", () => {
    const email = memberSermonEmail(base);
    expect(email.subject).toBe("New sermon from Sample Church: Strength for the Waiting Season");
    expect(email.text).toContain(base.readUrl);
    expect(email.text).toContain(base.stopUrl);
    expect(email.html).toContain("Read the sermon");
    expect(email.html).toContain("Stop these emails");
  });

  it("can't be broken by what's in a title", () => {
    expect(memberSermonEmail({ ...base, title: '<b>"Grace"</b>' }).html).not.toContain("<b>");
  });

  it("does without a first name or a preacher", () => {
    const email = memberSermonEmail({ ...base, firstName: " ", preacher: null });
    expect(email.text.startsWith("Hello,")).toBe(true);
    expect(email.text).toContain("1 November 2026");
  });
});

describe("shortOverview", () => {
  it("leaves a short one alone", () => {
    expect(shortOverview("  A  short one. ")).toBe("A short one.");
  });

  it("cuts a long one at a word", () => {
    const short = shortOverview("word ".repeat(200));
    expect(short.length).toBeLessThanOrEqual(281);
    expect(short.endsWith("word…")).toBe(true);
  });
});

describe("memberSermonsEmail", () => {
  const several = {
    churchName: "Sample Church",
    firstName: "Sam",
    sermons: [
      { title: "Doers of the Word", preacher: "Sample Preacher", preachedAt: "2026-11-01T09:00:00.000Z", readUrl: "https://reedark.com/companion/1" },
      { title: '<i>Prayer</i> Instead of Panic', preacher: null, preachedAt: "2026-11-04T17:00:00.000Z", readUrl: "https://reedark.com/companion/2" },
    ],
    allUrl: "https://reedark.com/companion",
    stopUrl: "https://reedark.com/api/members/unsubscribe?u=1&t=2",
  };

  it("lists every sermon with its link, in one email", () => {
    const email = memberSermonsEmail(several);
    expect(email.subject).toBe("2 new sermons from Sample Church");
    for (const s of several.sermons) {
      expect(email.html).toContain(s.readUrl);
      expect(email.text).toContain(s.readUrl);
    }
    expect(email.html).toContain("2 new sermons");
    expect(email.html).toContain("Stop these emails");
    expect(email.text).toContain(several.stopUrl);
  });

  it("can't be broken by what's in a title", () => {
    expect(memberSermonsEmail(several).html).not.toContain("<i>");
  });
});

