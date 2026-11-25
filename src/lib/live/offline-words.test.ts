import { describe, expect, it } from "vitest";
import { fixHeard } from "./offline-words";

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

  it("leaves ordinary words alone", () => {
    for (const t of [
      "look at verse 4 and the journey it",
      "some things can no longer be done",
      "Look at Deuteronomy 2:13, and you see",
      "some 20 people came for 3 days",
      "we waited for 20 minutes",
      "I'll look for 2 more",
    ])
      expect(fixHeard(t)).toBe(t);
  });
});
