import { describe, expect, it } from "vitest";
import { soundsLikeScripture, wordsAfterCue } from "./paraphrase-cue";

describe("a line that brings in scripture without a reference", () => {
  it("is heard in the ways preachers say it", () => {
    for (const line of [
      "The Bible says God loved the world so much that he gave his one and only son",
      "Jesus said come to me all you who are weary and I will give you rest",
      "It is written, man shall not live by bread alone",
      "Paul wrote that we can do all things through Christ who gives us strength",
      "God's word tells us to be anxious for nothing",
      "Like the psalmist said, the Lord is my shepherd",
    ])
      expect(soundsLikeScripture(line), line).toBe(true);
  });
  it("isn't every line about God", () => {
    for (const line of ["God is good all the time", "Let's lift our hands and worship Jesus", "Turn to your neighbour and say welcome", "We are going to the youth camp next week", "I heard the man of God said that when his wife said they are greedy"])
      expect(soundsLikeScripture(line), line).toBe(false);
  });
  it("counts the words after the cue, so a cue that ends the line waits for the next", () => {
    expect(wordsAfterCue("And you know what the Bible says?")).toBe(0);
    expect(wordsAfterCue("The Bible says be anxious for nothing but in everything by prayer")).toBe(9);
  });
});

// The Hope Nation Church, 2026-11-29.
it("hears 'Paul was saying' as scripture brought in", () => {
  expect(soundsLikeScripture("Philippians, yes, was part of Philippians two. Paul was saying that I desire that you")).toBe(true);
  expect(soundsLikeScripture("The Bible was saying that we should not be anxious")).toBe(true);
  expect(soundsLikeScripture("my wife was saying that we should leave early")).toBe(false);
});

