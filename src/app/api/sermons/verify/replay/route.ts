import { createClient } from "@supabase/supabase-js";
import { readBuiltInBible } from "@/lib/scripture/built-in-server";
import { NextResponse, type NextRequest } from "next/server";
import { VerseTextIndex } from "@/lib/scripture/verse-text";
import { verifyVerse } from "@/lib/live/verify";
import { likelyVerses } from "@/lib/live/verify-replay";
import { supabaseServer } from "@/lib/supabase/server";

// For a platform admin: the Likely verses of past services (cards, not sure
// enough to go up by themselves), each put to the AI's second look
// (lib/live/verify.ts) as during a service, to see which it would have put
// up, before relying on it. Changes nothing and shows churches nothing.
// ?from=2026-11-15 (default: the last 14 days), ?service=<id>; 40 a page
// (?skip= for the next).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const PAGE = 40;
const AT_ONCE = 2;
const STOP_MS = 260_000;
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

  const one = req.nextUrl.searchParams.get("service");
  const from = req.nextUrl.searchParams.get("from");
  const since = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(from).toISOString() : new Date(Date.now() - 14 * 86_400_000).toISOString();
  let q = db.from("services").select("id, started_at, churches(name)").order("started_at");
  q = one ? q.eq("id", one) : q.gte("started_at", since);
  const { data: services } = await q;

  const rows: { church: string; date: string; minute: number; ref: string; text: string; heard: string; kind: string; confidence: number; verdict?: string }[] = [];
  for (const s of services ?? []) {
    const segs: { start_ms: number; text: string }[] = [];
    for (let f = 0; ; f += 1000) {
      const { data } = await db.from("transcript_segments").select("start_ms, text").eq("service_id", s.id).order("seq").range(f, f + 999);
      segs.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const church = (s.churches as unknown as { name: string } | null)?.name ?? "";
    for (const l of likelyVerses(segs, kjv, index)) rows.push({ church, date: s.started_at.slice(0, 10), minute: Math.round(l.at / 6000) / 10, ...l });
  }
  const all = rows.length;
  const skip = Math.max(0, Number(req.nextUrl.searchParams.get("skip")) || 0);
  const page = rows.slice(skip, skip + PAGE);

  let next = 0;
  const work = async () => {
    while (next < page.length && Date.now() - started < STOP_MS) {
      const r = page[next++];
      let got = await verifyVerse(r, 8000);
      for (let i = 1; i < 4 && !got.ok && /429/.test(got.why) && Date.now() - started < STOP_MS; i++) {
        await new Promise((res) => setTimeout(res, 1500 * i));
        got = await verifyVerse(r, 8000);
      }
      r.verdict = got.ok ? (got.yes ? "yes" : "no") : `no answer (${got.why})`;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  const yes = page.filter((r) => r.verdict === "yes").length;
  const no = page.filter((r) => r.verdict === "no").length;
  const u = new URL(req.nextUrl);
  u.searchParams.set("skip", String(skip + page.length));
  const html = `<!doctype html><meta charset="utf-8"><title>Second look replay</title>
<style>body{font:13px system-ui,sans-serif;margin:16px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f4f4f4;position:sticky;top:0}.y{color:#0a7a2f;font-weight:600}.n{color:#a15c00;font-weight:600}.h{max-width:380px;color:#333}.k{max-width:300px;color:#555}</style>
<h1 style="font-size:18px">The AI's second look at Likely verses: replay</h1>
<p>${all} Likely verses in ${(services ?? []).length} services. This page: ${all ? skip + 1 : 0} to ${skip + page.length}: ${yes} would have gone up (yes), ${no} stayed cards (no), ${page.length - yes - no} not answered.</p>
<p>Check the "yes" rows: each is a verse that would have gone up by itself. A wrong one there is what we must not have.</p>
<table><tr><th>Church</th><th>Date</th><th>Min</th><th>Heard (the end)</th><th>Verse</th><th>Text</th><th>AI</th></tr>
${page.map((r) => `<tr><td>${escape(r.church)}</td><td>${r.date}</td><td>${r.minute}</td><td class="h">…${escape(r.heard.slice(-260))}</td><td>${escape(r.ref)}<br><small>${r.kind} ${r.confidence}</small></td><td class="k">${escape(r.text.slice(0, 220))}</td><td class="${r.verdict === "yes" ? "y" : "n"}">${escape(r.verdict ?? "not reached")}</td></tr>`).join("\n")}
</table>
${skip + page.length < all ? `<p style="margin-top:12px"><a href="${escape(u.pathname + u.search)}">Next ${Math.min(PAGE, all - skip - page.length)}</a></p>` : ""}`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
