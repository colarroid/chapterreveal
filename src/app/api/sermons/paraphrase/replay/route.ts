import { createClient } from "@supabase/supabase-js";
import { readBuiltInBible } from "@/lib/scripture/built-in-server";
import { NextResponse, type NextRequest } from "next/server";
import { formatRef } from "@/lib/scripture/parser";
import { versesFor } from "@/lib/scripture/bible";
import { VerseTextIndex } from "@/lib/scripture/verse-text";
import { findParaphrase } from "@/lib/live/paraphrase";
import { paraphraseAsks } from "@/lib/live/paraphrase-replay";
import { supabaseServer } from "@/lib/supabase/server";

// For a platform admin: every line of past services that would have been
// asked about as a verse in the preacher's own words, through the same AI,
// to see the verses it would have offered as cards. Changes nothing and shows
// churches nothing. ?days=14 (default 60), ?from=2026-11-01, ?service=<id>
// for one service; 60 lines a page (?skip= for the next).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Two at a time, each asked again while the AI is busy: four at once ran into its limit (429) after about 80. */
const AT_ONCE = 2;
const TRIES = 5;
/** Lines asked about per page, so a page comes back well inside the time allowed; a link goes on to the next. */
const PAGE = 60;
/** Stop asking with this much of the time left, so the page still comes back. */
const STOP_MS = 270_000;
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { data: admin } = await (await supabaseServer()).rpc("is_platform_admin");
  if (admin !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Not set up" }, { status: 500 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  // The built-in KJV, from the private bucket.
  const kjv = await readBuiltInBible(db, "kjv");
  if (!kjv) return NextResponse.json({ error: "Couldn't read the KJV" }, { status: 500 });
  const index = await VerseTextIndex.build(kjv, Infinity);

  const days = Math.min(Number(req.nextUrl.searchParams.get("days")) || 60, 365);
  const one = req.nextUrl.searchParams.get("service");
  let q = db.from("services").select("id, started_at, churches(name)").order("started_at");
  const fromDate = req.nextUrl.searchParams.get("from");
  const since = fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? new Date(fromDate).toISOString() : new Date(Date.now() - days * 86_400_000).toISOString();
  q = one ? q.eq("id", one) : q.gte("started_at", since);
  const { data: services } = await q;

  const rows: { church: string; date: string; minute: number; heard: string; verse?: string; text?: string; why?: string }[] = [];
  for (const s of services ?? []) {
    const segs: { start_ms: number; text: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await db.from("transcript_segments").select("start_ms, text").eq("service_id", s.id).order("seq").range(from, from + 999);
      segs.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const church = (s.churches as unknown as { name: string } | null)?.name ?? "";
    for (const a of paraphraseAsks(segs, kjv, index)) rows.push({ church, date: s.started_at.slice(0, 10), minute: Math.round(a.at / 6000) / 10, heard: a.heard });
  }

  const skip = Math.max(0, Number(req.nextUrl.searchParams.get("skip")) || 0);
  const all = rows.length;
  rows.splice(0, skip);
  rows.splice(PAGE);
  let next = 0;
  const work = async () => {
    while (next < rows.length && Date.now() - started < STOP_MS) {
      const r = rows[next++];
      const got = await findParaphrase(r.heard, TRIES, started + STOP_MS);
      if (!got.ok) {
        r.why = `AI unavailable: ${got.why}`;
        continue;
      }
      if (!got.ref) {
        r.why = "no verse";
        continue;
      }
      r.verse = formatRef(got.ref);
      r.text = versesFor(kjv, got.ref)
        .map((v) => v.text)
        .join(" ");
      r.why = "";
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  const asked = rows.filter((r) => r.why !== undefined).length;
  const cards = rows.filter((r) => r.verse).length;
  const none = rows.filter((r) => r.why === "no verse").length;
  const failed = asked - cards - none;
  const html = `<!doctype html><meta charset="utf-8"><title>Paraphrase replay</title>
<style>body{font:13px system-ui,sans-serif;margin:16px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f4f4f4;position:sticky;top:0}.y{color:#0a7a2f;font-weight:600}.n{color:#888}.h{max-width:420px}.k{color:#555;max-width:380px}</style>
<h1 style="font-size:18px">Verses in the preacher's own words: replay</h1>
<p>${all} lines asked about in ${(services ?? []).length} services. This page: ${all ? skip + 1 : 0} to ${skip + rows.length}. ${asked - failed} answered: ${cards} would have been a card, ${none} no verse.${failed ? ` ${failed} the AI couldn't answer (busy or down).` : ""}${asked < rows.length ? ` ${rows.length - asked} not reached in time: open with ?days= fewer, or ?from= a date (2026-11-01), to see them.` : ""}</p>
<table><tr><th>Church</th><th>Date</th><th>Min</th><th>Heard</th><th>Card</th><th>Verse (KJV)</th></tr>
${rows
  .map((r) => `<tr><td>${escape(r.church)}</td><td>${r.date}</td><td>${r.minute}</td><td class="h">${escape(r.heard)}</td><td class="${r.verse ? "y" : "n"}">${r.verse ? escape(r.verse) : escape(r.why ?? "")}</td><td class="k">${escape(r.text ?? "")}</td></tr>`)
  .join("\n")}
</table>
${skip + rows.length < all ? (() => { const u = new URL(req.nextUrl); u.searchParams.set("skip", String(skip + rows.length)); return `<p style="margin-top:12px"><a href="${escape(u.pathname + u.search)}">Next ${Math.min(PAGE, all - skip - rows.length)} lines</a></p>`; })() : ""}`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
