import { describe, expect, it } from "vitest";
import { fixHeard, withoutNonsense } from "./offline-words";

describe("fixHeard", () => {
  // As the offline model wrote them at Pastor Poju Oyemade's service (2026-11-22).
  it("puts right the references it misheard", () => {
    expect(fixHeard("Like I said, scribe, it look 179.")).toBe("Like I said, scribe, it Luke 179.");
    expect(fixHeard("Alright, so a look 1714 here, their light came")).toBe("Alright, so a Luke 1714 here, their light came");
    expect(fixHeard("look chapter 17 and verse 14")).toBe("Luke chapter 17 and verse 14");
    expect(fixHeard("here some four for seven huh that was put gladness")).toBe("here Psalm four verse seven huh that was put gladness");
    expect(fixHeard("So you can now go to a zkel you are one fine what flint means a zkel 3 and verse 9")).toBe(
      "So you can now go to Ezekiel you are one fine what flint means Ezekiel 3 and verse 9",
    );
    expect(fixHeard("It says in a z-kel 3 and verse 9")).toBe("It says in Ezekiel 3 and verse 9");
    expect(fixHeard("Turn to Psalm 4 for 7")).toBe("Turn to Psalm 4 verse 7");
    expect(fixHeard("Romans eight for twenty-eight")).toBe("Romans eight verse twenty-eight");
  });

  // The Habitat Church, 2026-11-29: a whole service heard on the computer.
  it("puts right Hosea and Luke as it heard them there", () => {
    expect(fixHeard("based on the word of god in osseus chapter 10 verse 12 you see")).toBe("based on the word of god in Hosea chapter 10 verse 12 you see");
    expect(fixHeard("breaking up the hardened heart after october about osia 10 12")).toBe("breaking up the hardened heart after october about Hosea 10 12");
    expect(fixHeard("Luch after 8 was 14 talking about")).toBe("Luke chapter 8 verse 14 talking about");
  });

  it("'vs' between numbers, and a range cut at its comma (a test at Grace Assembly, 2026-11-30; Acts 20:20-24, 2026-11-22)", () => {
    expect(fixHeard("Second Corinthians 2 vs 11")).toBe("Second Corinthians 2 verse 11");
    expect(fixHeard("Mark 4 vs. 8")).toBe("Mark 4 verse 8");
    expect(fixHeard("Acts chapter twenty, verse twenty, to twenty-four.")).toBe("Acts chapter twenty, verse twenty to twenty-four.");
  });

  it("leaves ordinary words alone", () => {
    for (const t of [
      "look at verse 4 and the journey it",
      "some things can no longer be done",
      "Look at Deuteronomy 2:13, and you see",
      "some 20 people came for 3 days",
      "we waited for 20 minutes",
      "I'll look for 2 more",
      "he looked after 8 children",
      "it was 10 to 12 when we started",
      "after 2 years in chapter 3 was the hardest",
      "it was England vs France",
      "we scored 2 vs their 3",
      "from verse 4, to the end",
    ])
      expect(fixHeard(t)).toBe(t);
  });
});

describe("withoutNonsense: what the model makes up over singing and music", () => {
  const w = withoutNonsense;
  it("stuck on a phrase: the line goes", () => {
    expect(w("I'm a priest. I'm a priest. I'm a priest. I'm a priest. I'm a priest. I")).toBe("");
    expect(w("They said, hey, hey, hey, hey, hey, hey, hey, hey,")).toBe("");
    expect(w("Oh, oh, oh, oh, oh, oh, oh, oh")).toBe("");
  });
  it("stuck within real words: they stay, the loop once", () => {
    expect(w("If God points out the things we have done, would we be, be, be, be, be, be,")).toBe("If God points out the things we have done, would we be,");
    expect(w("and the rest of the S.S.S.S.S.S.S.S")).toBe("and the rest of the");
    expect(w("I'm going to make a lot of money. I'm going to make a lot of money. I'm going to make a lot of money.")).toBe("I'm going to make a lot of money.");
  });
  it("praise repeated is praise, kept once; a verse in a loop stays", () => {
    expect(w("I'm here to praise you. Praise you. Praise you. Praise you. Praise you. Praise you. Pra")).toMatch(/praise you/i);
    expect(w("Proverbs 11:11 Proverbs 11:11 Proverbs 11:11 Proverbs 11:11 Proverbs 11:11 Pro")).toBe("Proverbs 11:11");
  });
  it("rude words and video endings never reach the screen", () => {
    expect(w("It's about how they make all the shit.")).toBe("");
    expect(w("I don't need to worry about it. I'll see you in the next video.")).toBe("I don't need to worry about it.");
    expect(w("♪ hallelujah ♪ ♪ we join the elders ♪")).toBe("hallelujah we join the elders");
    expect(w("♪ ♪ ♪")).toBe("");
  });
  it("a preacher's own words are left alone", () => {
    for (const t of ["Holy, holy, holy is the Lord of hosts.", "Praise the Lord. Praise the Lord. Hallelujah.", "Thou shalt not covet thy neighbour's ass.", "I beseech ye therefore brethren by the mercies of God, that ye present your bodies a living sacrifice.", "Verse 23, 24 says, whatever we do,", "Turn to 2 Peter 4:7, 4:8 and 4:9."]) expect(w(t)).toBe(t);
  });
});
