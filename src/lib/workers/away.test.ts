import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { findByWords, findTyped, keepPlain, plainVerses, wordsReady } from "@/lib/scripture/word-search";
import { packedBuffers, packSongs, SongIndex, type IndexedSong } from "@/lib/songs/matcher";
import { songIndexFor } from "./away";

const text = fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8");
const kjv = (): Translation => ({ ...JSON.parse(text), id: "kjv" });

const songs: IndexedSong[] = [
  { id: "a", title: "A", slides: [{ text: "Great is thy faithfulness\nmorning by morning" }, { text: "Summer and winter\nspringtime and harvest" }, { text: "Great is thy faithfulness\nmorning by morning" }] },
  { id: "b", title: "B", slides: [{ text: "Holy holy holy\nLord God almighty" }, { text: "Early in the morning\nour song shall rise" }] },
] as IndexedSong[];

describe("indexes built on another thread", () => {
  it("an index handed over finds what one built here does", () => {
    const packed = packSongs(songs);
    // As postMessage sends it: its memory moved, the rest copied.
    const over = structuredClone(packed, { transfer: packedBuffers(packed) });
    const [away, here] = [new SongIndex(songs, over), new SongIndex(songs)];
    for (const heard of ["great is thy faithfulness morning by morning", "early in the morning our song shall rise"])
      for (const at of [null, { song: 0, slide: 1, next: 2 }]) expect(away.match(heard, at)).toEqual(here.match(heard, at));
    expect(away.match("great is thy faithfulness morning by morning", { song: 0, slide: 1, next: 2 })?.slide).toBe(2);
  });
  it("is built on the page where there's no other thread", async () => {
    expect((await songIndexFor(songs)).match("holy holy holy lord god almighty")?.song).toBe(1);
  });
  it("a Bible's words handed over are searched the same", () => {
    const [away, here] = [kjv(), kjv()];
    expect(keepPlain(away, plainVerses(away.books).join("\n"))).toBe(true);
    for (const q of ["the lord is my shepherd", "john 3 so loved"]) expect(findTyped(q, away)).toEqual(findTyped(q, here));
    expect(findByWords("all things work together for good", away)[0].ref.chapter).toBe(8);
  });
  it("refuses a Bible's words that aren't all there", () => {
    const t = kjv();
    expect(keepPlain(t, "only one line")).toBe(false);
    expect(wordsReady(t)).toBe(false);
  });
});
