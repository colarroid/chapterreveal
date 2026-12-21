import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { versesFor, type Translation } from "./bible";
import { KJV_SHAPE } from "./kjv-shape";
import { formatRef, parseSearch } from "./parser";
import { STORIES, storyIn } from "./stories";

const kjv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation;
const at = (line: string) => {
  const h = storyIn(line);
  return h && formatRef(h.ref);
};

describe("stories", () => {
  it.each(STORIES.map((x) => [x.name, x] as const))("%s is where it says", (_, x) => {
    const ref = parseSearch(x.ref, KJV_SHAPE);
    expect(ref?.verseStart).toBeDefined();
    expect(versesFor(kjv, ref!).map((v) => v.text).join(" ").toLowerCase()).toContain(x.has.toLowerCase());
  });

  it.each([
    ["The story of the prodigal son is an expression of gospel.", "Luke 15:11-32"],
    ["and it's concerning the parable of the ten virgins.", "Matthew 25:1-13"],
    ["You know the story of ten lepers.", "Luke 17:12-19"],
    ["This is the story of Ananias and Zephaniah.", "Acts 5:1-11"],
    ["The scripture where the disciples asked Jesus, how many times should we forgive our brother?", "Matthew 18:21-22"],
    ["Remember the case of the woman with the issue of blood", "Mark 5:25-34"],
    ["Talking about the story of Gideon", "Judges 6:11-12"],
  ])("%s", (line, want) => expect(at(line)).toBe(want));

  it.each([
    "I have a job for you this week.",
    "Brother Joseph and Sister Hannah will lead us.",
    "Use your talents for God.",
    "John the prophet of our time, Nehemiah Adeyemi, is here.",
    "You are workers in the vineyard of God.",
  ])("leaves %s", (line) => expect(at(line)).toBeNull());
});
