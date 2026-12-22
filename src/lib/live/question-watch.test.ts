import { describe, expect, it } from "vitest";
import { QUESTION_EVERY_MS } from "./bible-question";
import { QuestionWatch } from "./question-watch";

const run = (...lines: string[]) => {
  const w = new QuestionWatch();
  return lines.map((l, i) => w.hear(l, i * 10_000)).map((h) => h && (h.do === "show" ? h.answer : h.do));
};
const AHAZ = "King at 20, reigned 16 years";

describe("a fact the preacher wants, line by line", () => {
  it("Ahaz (Hope Nation, 2026-12-20): the doubt comes before what it's about, and after", () => {
    expect(
      run(
        "Now, when I did my research, I found out that I think King Eaz and somebody helped me fact check this.",
        "King Eaz was twenty years when he became king. Right?",
        "And I think he ruled for either sixteen or twelve years.",
        "Let me fact check that too.",
      ),
    ).toEqual(["wait", AHAZ, AHAZ, AHAZ]);
  });

  it("not a fact here: asked with the next line, not twice", () => {
    const w = new QuestionWatch();
    w.hear("But after science said that, another theory came.", 0);
    expect(w.hear("I've forgotten the, I don't know whether it's cow marks, but whoever did economics", 1)?.do).toBe("wait");
    const next = w.hear("Population grows geometrically and resources arithmetically.", 2);
    expect(next?.do === "ask" && next.heard).toContain("cow marks");
    expect(next?.do === "ask" && next.heard).toContain("Population");
    expect(w.due(3)).toBeNull();
  });

  it("nothing more said: asked when the wait is over", () => {
    const w = new QuestionWatch();
    expect(w.hear("Please somebody fact check that for me.", 0)?.do).toBe("wait");
    expect(w.due(3_000)?.do).toBe("ask");
  });

  it("asked outright: at once, and not too often", () => {
    const w = new QuestionWatch();
    expect(w.hear("Who did Paul send to Crete?", 0)?.do).toBe("ask");
    expect(w.hear("Who did Paul send to Ephesus?", QUESTION_EVERY_MS - 1)).toBeNull();
    expect(w.hear("Who did Paul send to Philippi?", QUESTION_EVERY_MS)?.do).toBe("ask");
  });

  it("nothing in a prayer, or stopped for the church to finish", () => {
    expect(new QuestionWatch().hear("How old was Methuselah when he died?", 0, true)).toBeNull();
    expect(run("That he will be called Emmanuel. Which means what?", "For unto us a child is born, unto us a son is what?")).toEqual([null, null]);
  });
});
