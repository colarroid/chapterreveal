import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { shapeOf } from "./bible";
import { detectWithCarry, formatRef, unfinishedTail, type ParseContext } from "./parser";
import { bestQuote, quoteConfidence, VerseTextIndex } from "./verse-text";

// Every real service, heard again: each saved transcript line read through
// today's reference reader and quote matcher, line by line as the console
// read it, and compared with what was approved last time. A change that hears
// any line differently fails here, listing the lines, so a fix for one
// church can't quietly break what worked for another (2026-11-19: the
// midweek services' fixes changed one line in 28,000, the one meant).
//
// Needs the database (SB_URL and SB_KEY, a service key): skipped without
// them. Run: SB_URL=… SB_KEY=… npx vitest run src/lib/scripture/real-services.test.ts
// (behind a proxy, add NODE_USE_ENV_PROXY=1).
// A change made on purpose: run it again with UPDATE=1 to approve the new
// results. The approved file keeps a fingerprint of each line, never its words.

const URL_ = process.env.SB_URL;
const KEY = process.env.SB_KEY;
const APPROVED = path.join(__dirname, "real-services.approved.json");

async function rows<T>(query: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const base = URL_!.replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
    const res = await fetch(`${base}/rest/v1/${query}`, { headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}`, "Range-Unit": "items" } });
    const page = (await res.json()) as T[];
    if (!Array.isArray(page)) throw new Error(`${query}: ${JSON.stringify(page).slice(0, 200)}`);
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

describe.skipIf(!URL_ || !KEY)("every real service, heard again", () => {
  it("hears every line as approved", async () => {
    const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8"));
    const shape = shapeOf(kjv);
    const index = await VerseTextIndex.build(kjv, Infinity);
    const segments = await rows<{ service_id: string; seq: number; text: string }>("transcript_segments?select=service_id,seq,text&order=service_id,seq");

    const heard: Record<string, string> = {};
    const words: Record<string, string> = {};
    const serviceOf: Record<string, string> = {};
    let service = "";
    let ctx: ParseContext = {};
    let carry: string | null = null;
    let last = "";
    let current: { book: number; chapter: number; verse: number } | null = null;
    for (const g of segments) {
      if (g.service_id !== service) {
        service = g.service_id;
        ctx = {};
        carry = null;
        last = "";
        current = null;
      }
      const res = detectWithCarry(g.text, shape, ctx, carry);
      ctx = res.context;
      carry = unfinishedTail(carry ? `${carry} ${g.text}` : g.text);
      let result = res.detections.map((d) => `${formatRef(d.ref)}${d.correction ? "*" : ""} ${d.confidence}`).join(", ");
      const first = res.detections[0];
      if (first?.ref.verseStart !== undefined) current = { book: first.ref.book, chapter: first.ref.chapter, verse: first.ref.verseStart };
      if (!res.detections.length) {
        const places = { current, named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null, recent: [], misspoke: null };
        const f = bestQuote([{ index, id: "kjv" }], `${last} ${g.text}`, places);
        const c = f ? quoteConfidence(f.hit, places) : null;
        if (f && c !== null) {
          result = `quote ${formatRef({ book: f.hit.book, chapter: f.hit.chapter, verseStart: f.hit.verse })} ${c}`;
          current = { book: f.hit.book, chapter: f.hit.chapter, verse: f.hit.verse };
        }
      }
      last = g.text;
      if (!result) continue;
      const id = createHash("sha1").update(`${g.service_id}:${g.seq}:${g.text}`).digest("hex").slice(0, 16);
      heard[id] = result;
      words[id] = g.text;
      serviceOf[id] = g.service_id;
    }

    const services = [...new Set(segments.map((g) => g.service_id))].sort();
    if (process.env.UPDATE === "1" || !fs.existsSync(APPROVED)) {
      const sorted = Object.fromEntries(Object.entries(heard).sort(([a], [b]) => a.localeCompare(b)));
      fs.writeFileSync(APPROVED, `${JSON.stringify({ services, heard: sorted })}\n`);
      return;
    }
    const approved = JSON.parse(fs.readFileSync(APPROVED, "utf8")) as { services: string[]; heard: Record<string, string> };
    // Services recorded since the last approval aren't compared: approve them with UPDATE=1.
    const known = new Set(approved.services);
    const fromKnown = new Set(Object.keys(heard).filter((id) => known.has(serviceOf[id])));
    const changed: string[] = [];
    for (const id of fromKnown) if (approved.heard[id] !== heard[id]) changed.push(`"${words[id].slice(0, 100)}": ${approved.heard[id] ?? "nothing"} → ${heard[id]}`);
    // Lines heard before and not now (their words aren't kept: only that they changed).
    for (const id of Object.keys(approved.heard)) if (!(id in heard)) changed.push(`a line that heard ${approved.heard[id]} now hears nothing (or its service was deleted)`);
    expect(changed.slice(0, 60), `${changed.length} lines heard differently. If that's meant, approve with UPDATE=1.`).toEqual([]);
  }, 900_000);
});
