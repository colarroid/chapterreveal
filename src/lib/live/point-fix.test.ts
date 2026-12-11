import { describe, expect, it } from "vitest";
import { mayCorrect } from "./point-fix";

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
