// Builds public/bibles/words-1.json: the Hebrew and Greek word behind each
// word of the KJV, for word study in the console. Run once: npm run bible:words
//
// Sources:
// - The KJV with Strong's numbers from eBible.org (eng-kjv2006, public domain).
// - STEPBible.org's brief lexicons of extended Strong's, TBESH (Hebrew) and
//   TBESG (Greek), CC BY 4.0: the word, its transliteration and meaning. The
//   licence asks for the credit line kept in the file and shown on screen.
//
// Output shape:
// {
//   credit: string,
//   lex: { "H7456": [lemma, transliteration, gloss, meaning], ... },
//   tags: string[][][]  // [book][chapter][verse] = "humbled 6031|hunger 7456|..."
// }
// Tags are the KJV's own words, lower case, each with its Strong's number
// without the letter (H in the Old Testament, G in the New) or the zeros.
// Bump the file's number when its contents change: the console keeps it
// offline under its address, for good.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const KJV = "https://ebible.org/Scriptures/eng-kjv2006_usfm.zip";
const STEP = "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/";
const TBESH = STEP + encodeURIComponent("TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt");
const TBESG = STEP + encodeURIComponent("TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt");
const OUT = path.join(process.cwd(), "public", "bibles", "words-1.json");
const CREDIT = "Hebrew and Greek: STEPBible.org (CC BY)";

// USFM book codes in canonical order (Genesis = 0), as in src/lib/scripture/import.ts.
const CODES =
  "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(
    " ",
  );

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

// ---- The KJV's words and their numbers --------------------------------------

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kjv-strongs-"));
const zip = path.join(dir, "kjv.zip");
fs.writeFileSync(zip, await download(KJV));
// unzip where there is one; Windows and macOS tar read zip files too.
try {
  execFileSync("unzip", ["-oq", zip, "-d", dir]);
} catch {
  execFileSync("tar", ["-xf", zip, "-C", dir]);
}

const kjv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "bibles", "kjv.json"), "utf8"));
const tags = kjv.books.map((b) => b.map((c) => c.map(() => "")));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".usfm"))) {
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  const book = CODES.indexOf(text.match(/\\id (\w+)/)?.[1] ?? "");
  if (book < 0) continue;
  const prefix = book < 39 ? "H" : "G";
  let chapter = 0;
  // Verse by verse: each \v up to the next \v or \c.
  for (const part of text.split(/(?=\\[cv] )/)) {
    const c = part.match(/^\\c (\d+)/);
    if (c) {
      chapter = Number(c[1]);
      continue;
    }
    const v = part.match(/^\\v (\d+)/);
    if (!v || !chapter) continue;
    const verse = Number(v[1]);
    const words = new Map();
    // \w word|strong="H7456"\w* (or \+w inside other markers).
    for (const m of part.matchAll(/\\\+?w ([^|\\]+)\|strong="([^"]+)"/g)) {
      const num = m[2]
        .split(/\s+/)
        .map((s) => s.match(/^[HG]0*(\d+)/)?.[1])
        .find(Boolean);
      if (!num) continue;
      for (const w of m[1].toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? []) if (!words.has(w)) words.set(w, num);
    }
    if (tags[book]?.[chapter - 1]?.[verse - 1] === undefined) continue;
    tags[book][chapter - 1][verse - 1] = [...words].map(([w, n]) => `${w} ${n}`).join("|");
  }
  if (prefix === "H" && book === 0 && !tags[0][0][0]) throw new Error("Genesis 1:1 has no words: the USFM format has changed");
}
fs.rmSync(dir, { recursive: true, force: true });

// ---- What each number means ---------------------------------------------------

const plain = (html) =>
  html
    .replace(/<ref[^>]*>.*?<\/ref>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const latin = (s) => /[a-z]/i.test(s) && !/[Ͱ-Ͽἀ-῿֐-׿]/.test(s);
const cut = (s, max = 150) => (s.length <= max ? s : s.slice(0, s.lastIndexOf(" ", max)).replace(/[,;:]$/, "") + "…");

/** A short meaning: the outline's main senses (Hebrew), or the bold senses (Greek, Abbott-Smith). */
function meaning(html) {
  const lines = html.split(/<br\s*\/?>/i).map(plain);
  const senses = lines.filter((l) => /^\d+\)\s/.test(l)).map((l) => l.replace(/^\d+\)\s*/, ""));
  if (senses.length) return cut(senses.slice(0, 3).join("; "));
  const bold = [...html.matchAll(/<b>(.*?)<\/b>/gi)].map((m) => plain(m[1]).replace(/[:;,.]+$/, "")).filter(latin);
  const picked = [];
  for (const b of bold) {
    // Headings ("Of divine love") and repeats ("a god" after "a god or deity") aren't senses.
    if (/^(Of|In|With|As|To|By|For|From|On)\b/.test(b) || /^(anarthrous|articular|metaph|absol|pass|mid|indecl)/i.test(b) || picked.some((p) => p.toLowerCase().includes(b.toLowerCase()))) continue;
    picked.push(b);
    if (picked.join("; ").length > 40 || picked.length === 3) break;
  }
  if (picked.length) return cut(picked.join("; "));
  // Names: the first line ("A man living at the time of…").
  return cut(lines.find((l) => latin(l) && l.length > 3) ?? "");
}

const lex = {};
for (const url of [TBESH, TBESG]) {
  const text = (await download(url)).toString("utf8");
  for (const row of text.split(/\r?\n/)) {
    const cols = row.split("\t");
    const id = cols[0]?.match(/^([HG])0*(\d+)[A-Za-z]?$/);
    if (!id || cols.length < 8) continue;
    // The first entry for a number is its main sense.
    const key = id[1] + id[2];
    if (lex[key]) continue;
    const [, , , lemma, xlit, , gloss, html] = cols;
    lex[key] = [lemma.trim(), xlit.trim().replace(/\./g, "·"), gloss.trim(), meaning(html)];
  }
}

// Only the numbers the KJV uses.
const used = new Set();
tags.forEach((b, i) => b.flat().forEach((v) => v && v.split("|").forEach((p) => used.add((i < 39 ? "H" : "G") + p.split(" ")[1]))));
const kept = Object.fromEntries(Object.entries(lex).filter(([k]) => used.has(k)));
const missing = [...used].filter((k) => !lex[k]);

fs.writeFileSync(OUT, JSON.stringify({ credit: CREDIT, lex: kept, tags }));
const verses = tags.flat(2).filter(Boolean).length;
console.log(`Wrote ${OUT}: ${verses} verses tagged, ${Object.keys(kept).length} words, ${missing.length} numbers with no entry, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
if (missing.length) console.log("No entry:", missing.slice(0, 20).join(" "));
