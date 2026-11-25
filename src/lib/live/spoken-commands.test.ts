import { describe, expect, it } from "vitest";
import { commandsIn, cuesIn } from "./spoken-commands";

describe("commandsIn", () => {
  it("hears 'next verse' and 'previous verse' anywhere", () => {
    expect(commandsIn("Now let's continue, next verse.")).toEqual(["next"]);
    expect(commandsIn("go to the previous verse")).toEqual(["prev"]);
  });
});

describe("cuesIn, on a real sermon (Hope Nation, 8 November 2026)", () => {
  it("moves on for 'next' said to the media desk", () => {
    expect(cuesIn("Next, next.")).toEqual(["next"]);
    expect(cuesIn("Because the understanding of that scripture is faulty. Let's go to the next one.")).toEqual(["next"]);
    expect(cuesIn("Next.")).toEqual(["next"]);
    expect(cuesIn("Okay, next please.")).toEqual(["next"]);
  });

  it("goes to a verse named on its own", () => {
    expect(cuesIn("twenty six.")).toEqual([{ verse: 26 }]);
    expect(cuesIn("Thirty four.")).toEqual([{ verse: 34 }]);
    expect(cuesIn("there's one more, yeah. Thirty four.")).toEqual([{ verse: 34 }]);
    expect(cuesIn("Verse twenty six.")).toEqual([{ verse: 26 }]);
  });

  it("goes back one", () => {
    expect(cuesIn("Go back one.")).toEqual(["prev"]);
    expect(cuesIn("The one before.")).toEqual(["prev"]);
  });

  it("hears a bare 'back' or 'go back'", () => {
    expect(cuesIn("Back.")).toEqual(["prev"]);
    expect(cuesIn("Go back.")).toEqual(["prev"]);
    expect(cuesIn("Media, go back, please.")).toEqual(["prev"]);
    expect(cuesIn("Okay, go back.")).toEqual(["prev"]);
    expect(cuesIn("Let's go back.")).toEqual([]);
    expect(cuesIn("We are going back.")).toEqual([]);
  });

  it("leaves 'next' and numbers inside a sentence alone", () => {
    expect(cuesIn("You will listen to it next week because")).toEqual([]);
    expect(cuesIn("Starting with your immediate environment, then your next environment,")).toEqual([]);
    expect(cuesIn("He says do not walk, I will make their clothing next.")).toEqual([]);
    expect(cuesIn("What you will eat, what you will drink, or what you wear next.")).toEqual([]);
    expect(cuesIn("So let's go back to scriptures.")).toEqual([]);
    expect(cuesIn("They jumped. So let's go back. Thank you. He said,")).toEqual([]);
    expect(cuesIn("Two masters, and you would hate one.")).toEqual([]);
  });

  it("leaves 'next verse' to commandsIn, which already acted on it", () => {
    expect(cuesIn("clothings. Next verse.")).toEqual([]);
    expect(cuesIn("Next verse, because I'm going to thirty four.")).toEqual([]);
  });
});

describe("next verse as the transcriber mishears it", () => {
  // The Habitat Church, 2026-11-25: "the next fast", four times, and the screen didn't move.
  it("acts on 'next fast' and 'next bus' as they're heard", () => {
    expect(commandsIn("The next fast.")).toEqual(["next"]);
    expect(commandsIn("and took a lamb out of the flock, the next fast.")).toEqual(["next"]);
    expect(commandsIn("Next bus, please.")).toEqual(["next"]);
  });
  it("doesn't act on them a second time from the finished line", () => {
    expect(cuesIn("The next fast.")).toEqual([]);
    expect(cuesIn("Next bus.")).toEqual([]);
  });
  it("leaves fasting alone", () => {
    expect(commandsIn("Our next fasting programme starts on Monday.")).toEqual([]);
    expect(commandsIn("the next first fruits")).toEqual([]);
  });
});

