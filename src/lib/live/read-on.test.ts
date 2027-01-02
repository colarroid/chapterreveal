import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { ReadOn, saysVerse } from "./read-along";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const verse = (book: number, chapter: number, v: number) => kjv.books[book][chapter - 1][v - 1];
const [ISAIAH, JOHN, ROMANS, PSALMS, GENESIS] = [22, 42, 44, 18, 0];

/** The words of `lines` heard one at a time, `before` of them said before the verse went up: the words the screen moved on after, or null. */
function movesAfter(now: string, next: string, said: string, { before = "", again = false } = {}) {
  const earlier = before.split(" ").filter(Boolean);
  const words = said.split(" ");
  const on = new ReadOn(now, next, again);
  on.heard(earlier, earlier.length);
  for (let i = 1; i <= words.length; i++) if (on.heard([...earlier, ...words.slice(0, i)], earlier.length + i)) return words.slice(Math.max(0, i - 4), i).join(" ");
  return null;
}

describe("reading on past the verse named", () => {
  const [v1, v2] = [verse(PSALMS, 91, 1), verse(PSALMS, 91, 2)];

  it("goes to the next verse once it's been started, not as this one ends", () => {
    expect(movesAfter(v1, v2, v1)).toBeNull();
    expect(movesAfter(v1, v2, `${v1} ${v2}`)).toBe("say of the LORD");
  });

  it("follows a reader who drops the And, and a word misheard", () => {
    // City of Christ, 2026-12-20: Psalm 91 said as "I", with words misheard.
    expect(movesAfter(verse(PSALMS, 91, 9), verse(PSALMS, 91, 10), "Because I have made the Lord, which is my refuge, even the most high, my habitation, there shall no evil before me")).not.toBeNull();
    expect(movesAfter(verse(ROMANS, 12, 1), verse(ROMANS, 12, 2), "a living sacrifice, holy, acceptable unto God, which is your reasonable service, be not conformed to this world")).not.toBeNull();
  });

  it("stays while the preacher explains the verse, even in its words", () => {
    expect(movesAfter(v1, v2, `${v1} Now the secret place is where you dwell with God. I will say it again, the shadow of the Almighty is for those who abide. My God is good and in him we trust`)).toBeNull();
    // "He said, I know that you love me" isn't 1 John 4:19.
    expect(movesAfter(verse(61, 4, 18), verse(61, 4, 19), "There is no fear in love, but perfect love casteth out fear because fear hath torment. Are you not afraid? He said, I know that you love me")).toBeNull();
  });

  it("stays when the next verse is said but this one never was", () => {
    expect(movesAfter(v1, v2, "Somebody lift your hands. I will say of the Lord, he is my refuge")).toBeNull();
  });

  it("catches up when the verse went up late, the reader already on the next", () => {
    expect(movesAfter(v1, v2, "is my refuge and my fortress", { before: `${v1} I will say of the Lord, he` })).not.toBeNull();
  });

  it("gone back to a verse, waits for it to be read again", () => {
    const before = `${v1} ${v2}`;
    expect(movesAfter(v1, v2, "Let us look at that verse again, church", { before, again: true })).toBeNull();
    expect(movesAfter(v1, v2, `${v1} ${v2}`, { before, again: true })).toBe("say of the LORD");
  });

  it("isn't fooled by a refrain the verses share", () => {
    const [a, b] = [verse(PSALMS, 136, 1), verse(PSALMS, 136, 2)];
    expect(movesAfter(a, b, `${a} for his mercy endureth for ever. O give thanks unto the Lord`)).toBeNull();
    expect(movesAfter(a, b, `${a} ${b}`)).not.toBeNull();
  });

  describe("what's said between two verses", () => {
    const [LUKE, MATTHEW, EXODUS] = [41, 39, 1];
    /** As movesAfter, told the next verse's number. */
    const on = (book: number, chapter: number, v: number, said: string) => {
      const r = new ReadOn(verse(book, chapter, v), verse(book, chapter, v + 1), false, v + 1);
      const words = said.split(" ");
      r.heard([], 0);
      for (let i = 1; i <= words.length; i++) if (r.heard(words.slice(0, i), i)) return words.slice(Math.max(0, i - 3), i).join(" ");
      return null;
    };

    it("moves on a cue for the next one, straight after this one's words", () => {
      // Habitat, 2026-12-09.
      const v26 = "thou knewest that I reap where I sowed not and gather where I have not strolled.";
      expect(on(MATTHEW, 25, 26, `His Lord answered and said unto him, thou wicked and slothful servant, ${v26} The next one. Thou oughtest`)).toBe("The next one.");
      expect(on(LUKE, 6, 29, "And him that taketh away thy cloak, forbid not to take thy coat also next. Give to every man")).toBe("coat also next.");
      expect(on(LUKE, 6, 30, "Give to every man that asketh of thee. And of him that taketh away thy goods, ask them not again, continue. And as")).toBe("not again, continue.");
    });

    it("moves on the next verse's number, said as this one ends", () => {
      // Sons of God is Zion, 2026-12-27: the verse's last words misheard.
      expect(on(LUKE, 9, 54, "And when his disciples James and John saw this, they said, Lord, wilt thou that we command fire to come down from heaven? And consume them even as early as thee, fifty five. But he turned")).toBe("thee, fifty five.");
    });

    it("not those words said anywhere else, nor another number", () => {
      const v54 = "And when his disciples James and John saw this, they said, Lord, wilt thou that we command fire to come down from heaven and consume them, even as Elias did?";
      expect(on(LUKE, 9, 54, `${v54} Now these men had walked with Jesus for a long time and seen it all. Next. Who should be the next? Fifty five of us are here, and next week we continue`)).toBeNull();
      expect(on(LUKE, 9, 54, `${v54} Chapter ten. Forty people said the next thing to do`)).toBeNull();
      expect(on(39, 7, 22, "Many will say to me in that day, Lord")).toBeNull();
    });

    it("knows a verse begun without its \"and it came to pass\"", () => {
      expect(on(EXODUS, 12, 40, "Now the sojourning of the children of Israel who dwelt in Egypt was four hundred and thirty years. At the end of the four hundred and thirty years, even the selfsame day")).not.toBeNull();
    });
  });

  it("goes on through a chapter, a verse at a time", () => {
    const chapter = kjv.books[GENESIS][0].slice(0, 12);
    let at = 0;
    let on = new ReadOn(chapter[0], chapter[1]);
    const heard: string[] = [];
    chapter.forEach((text, i) => {
      for (const w of text.split(" ")) {
        heard.push(w);
        if (at < chapter.length - 1 && on.heard(heard, heard.length)) {
          at++;
          // Never ahead of the reader.
          expect(at).toBe(i);
          if (at < chapter.length - 1) on = new ReadOn(chapter[at], chapter[at + 1]);
        }
      }
    });
    expect(at).toBe(chapter.length - 1);
  });
});

describe("a verse of a list, then quoted", () => {
  it("knows its words, from anywhere in it, one of them off", () => {
    expect(saysVerse("John one twelve said, as many as are received, to them he gave power to become sons of God", verse(JOHN, 1, 12))).toBe(true);
    expect(saysVerse("Psalm one hundred verse two, serve the Lord with gladness", verse(PSALMS, 100, 2))).toBe(true);
  });

  it("doesn't take the reference, or talk around it, for the verse", () => {
    expect(saysVerse("Isaiah nine verse six, Micah five verse two, and Matthew one", verse(ISAIAH, 9, 6))).toBe(false);
    expect(saysVerse("and the Lord said unto him that he will go", verse(JOHN, 1, 12))).toBe(false);
  });

  it("not when the words are the verse on screen's too", () => {
    const words = "seek ye first the kingdom of God and his righteousness";
    expect(saysVerse(words, verse(39, 6, 33))).toBe(true);
    expect(saysVerse(words, verse(39, 6, 33), verse(39, 6, 33))).toBe(false);
  });
});
