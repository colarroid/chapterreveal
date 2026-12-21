import { describe, expect, it } from "vitest";
import { markIn } from "./answer-mark";

const lit = (text: string, answer: string) => {
  const m = markIn(text, answer);
  return m && text.slice(...m);
};

describe("the answer in its verse", () => {
  it.each([
    ["But without faith it is impossible to please him: for he that cometh to God", "please him", "please him"],
    ["And Nathan said to David, Thou art the man.", "Nathan the prophet", "Nathan"],
    ["that he gave his only begotten Son, that whosoever believeth", "Only begotten son", "only begotten Son"],
    ["And there we saw the giants, the sons of Anak", "The sons of Anak", "the sons of Anak"],
    ["one of them, when he saw that he was healed, turned back", "A Samaritan", null],
    ["And he said unto the man", "He fled to the hills", null],
  ])("%s | %s", (text, answer, want) => expect(lit(text, answer)).toBe(want));
});
