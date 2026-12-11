import { describe, expect, it } from "vitest";
import { acceptFix, mayCorrect } from "./point-fix";

describe("mayCorrect", () => {
  it("asks about a line that repeats the point with a word changed, or corrects it", () => {
    expect(mayCorrect("Do away with detraction", "Distraction. Do away with distraction.")).toBe(true);
    expect(mayCorrect("Watch how you lose respect", "I said watch how you lose respect for God")).toBe(true);
    expect(mayCorrect("Set prayers", "Priorities, not prayers.")).toBe(true);
  });
  it("not a line that explains it, says it again unchanged, or is something else", () => {
    expect(mayCorrect("Set priorities", "If you cannot set priority, even daily priority, you can't maximize time and fulfil destiny in this life.")).toBe(false);
    expect(mayCorrect("Set priorities", "Set priorities.")).toBe(false);
    expect(mayCorrect("You must be disciplined", "Let's turn to Proverbs chapter six.")).toBe(false);
  });
});

describe("acceptFix", () => {
  it("takes a plain correction", () => {
    expect(acceptFix("Do away with detraction", "Do away with distraction", "Distraction. Do away with distraction.")).toBe(true);
    expect(acceptFix("Watch how you lose respect", "Watch how you lose respect for God", "I said watch how you lose respect for God.")).toBe(true);
    expect(acceptFix("Set prayers", "Set priorities", "Priorities, not prayers. Set priorities.")).toBe(true);
    expect(acceptFix("God is our side", "God is on our side", "God is on our side. On our side.")).toBe(true);
    expect(acceptFix("The law of sin the end from the beginning", "The law of seeing the end from the beginning", "Seeing. The law of seeing the end from the beginning.")).toBe(true);
  });
  it("not a rewording of a point the preacher is only explaining (Kimi did these, 2026-12-11)", () => {
    expect(acceptFix("Set priorities", "Set daily priorities", "If you cannot set priority, even daily priority, you can't maximize time.")).toBe(false);
    expect(acceptFix("The fleeting days", "The days are fleeting", "The days are fleeting, so we must number our days.")).toBe(false);
  });
});
