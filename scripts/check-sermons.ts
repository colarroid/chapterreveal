// Sermons from other churches, checked: every .txt in a folder (one sermon
// each: YouTube captions from tactiq.io, or plain text) read as a console
// would hear it live (lib/scripture/sermon-text.ts), with a report of what was
// found and what it could not place. The transcripts stay out of the code.
//   npm run check:sermons -- ~/sermons
import fs from "node:fs";
import path from "node:path";
import { shapeOf, type Translation } from "../src/lib/scripture/bible";
import { VerseTextIndex } from "../src/lib/scripture/verse-text";
import { checkSermon, clock, readSermonText } from "../src/lib/scripture/sermon-text";
const dir = process.argv[2];
if (!dir) throw new Error("Which folder? npm run check:sermons -- path/to/folder");
const kjv: Translation = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../data/bibles/kjv.json"), "utf8"));
const shape = shapeOf(kjv);
const indexes = [{ index: await VerseTextIndex.build(kjv, Infinity), id: "kjv" }];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".txt"))) {
  const s = readSermonText(fs.readFileSync(path.join(dir, f), "utf8"));
  const c = checkSermon(s, shape, indexes, (b, ch, v) => kjv.books[b]?.[ch - 1]?.[v - 1]);
  console.log(`\n=== ${s.title || f}\n${c.lines} lines | found ${c.found.length} (${c.found.filter((x) => x.kind === "reference").length} references, ${c.found.filter((x) => x.kind === "quote").length} quotes) | sounds like scripture, unplaced ${c.unplaced.length} | names a book, unplaced ${c.named.length}`);
  console.log("\n-- FOUND");
  for (const x of c.found) console.log(`${clock(x.at)}  ${x.label.padEnd(18)} ${x.kind.padEnd(9)} ${x.confidence.toFixed(2)}  ${x.text.slice(0, 140)}`);
  console.log("\n-- NAMES A BOOK, NOTHING FOUND");
  for (const x of c.named) console.log(`${clock(x.at)}  [${x.book}] ${x.text.slice(0, 160)}`);
  console.log("\n-- SOUNDS LIKE SCRIPTURE, NOTHING FOUND");
  for (const x of c.unplaced) console.log(`${clock(x.at)}  ${x.text.slice(0, 160)}`);
}
