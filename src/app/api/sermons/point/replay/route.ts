import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { titlePoint } from "@/lib/live/point-title";
import { PointTracker, type HeardPoint } from "@/lib/live/sermon-points";
import { supabaseServer } from "@/lib/supabase/server";

// For a platform admin: every sermon point heard in past services, replayed
// through the same detection and the same AI title the console uses, to see
// what would have gone up by itself, what would have waited, and why.
// Changes nothing and shows churches nothing. ?days=14 (default 60),
// ?service=<id> for one service.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const AT_ONCE = 4;
/** Stop asking the AI with this much of the time left, so the page still comes back. */
const STOP_MS = 270_000;

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface Row {
  service: string;
  church: string;
  date: string;
  minute: number;
  point: HeardPoint;
  before: string;
  verse: string;
  title?: string | null;
  goes?: boolean;
  why?: string;
}

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { data: admin } = await (await supabaseServer()).rpc("is_platform_admin");
  if (admin !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Not set up" }, { status: 500 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  const days = Math.min(Number(req.nextUrl.searchParams.get("days")) || 60, 365);
  const one = req.nextUrl.searchParams.get("service");
  let q = db.from("services").select("id, started_at, churches(name)").order("started_at");
  q = one ? q.eq("id", one) : q.gte("started_at", new Date(Date.now() - days * 86_400_000).toISOString());
  const { data: services } = await q;

  // Every service through the point tracker, as the console hears it.
  const rows: Row[] = [];
  for (const s of services ?? []) {
    const segs: { seq: number; start_ms: number; end_ms: number | null; text: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await db.from("transcript_segments").select("seq, start_ms, end_ms, text").eq("service_id", s.id).order("seq").range(from, from + 999);
      segs.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    if (segs.length < 20) continue;
    const { data: verses } = await db.from("verses_shown").select("label, shown_at").eq("service_id", s.id).order("shown_at");
    const start = new Date(s.started_at).getTime();
    const church = (s.churches as unknown as { name: string } | null)?.name ?? "";
    const recent: string[] = [];
    let now = 0;
    const tracker = new PointTracker((point) => {
      const all = recent.join(" ");
      const at = all.lastIndexOf(point.text.slice(0, 40));
      const shown = (verses ?? []).filter((v) => new Date(v.shown_at).getTime() - start <= now).pop();
      rows.push({ service: s.id, church, date: s.started_at.slice(0, 10), minute: Math.round(now / 6000) / 10, point, before: at > 0 ? all.slice(Math.max(0, at - 500), at).trim() : "", verse: shown?.label ?? "" });
    });
    for (const seg of segs) {
      const at = seg.end_ms ?? seg.start_ms;
      for (let t = now + 1000; t < at; t += 1000) tracker.tick(t);
      now = Math.max(now, at);
      recent.push(...seg.text.split(/\s+/).filter(Boolean));
      if (recent.length > 200) recent.splice(0, recent.length - 200);
      tracker.heard(seg.text, now);
    }
    for (let t = now + 1000; t < now + 30_000; t += 1000) tracker.tick(t);
  }

  // Each point through the AI, a few at a time, with the titles before it in its service.
  const earlier = new Map<string, string[]>();
  let next = 0;
  const work = async () => {
    while (next < rows.length && Date.now() - started < STOP_MS) {
      const r = rows[next++];
      const key = r.service;
      const got = await titlePoint({ label: r.point.label, text: r.point.text, earlier: earlier.get(key) ?? [], before: r.before, verse: r.verse, overview: r.point.overview, announced: r.point.announced, question: r.point.question });
      if (!got.ok) {
        r.why = `AI unavailable: ${got.why}`;
        continue;
      }
      const t = got.result;
      // A run-through shows every point named, as its one slide would.
      r.title = t.points ? t.points.map((p, i) => `${r.point.number + i}. ${p}`).join("  ") : t.title;
      if (t.title) earlier.set(key, [...(earlier.get(key) ?? []), ...(t.points ?? [t.title]).map((p, i) => `${r.point.series} ${r.point.number + i}: ${p}`)].slice(-12));
      // The console's rule: sure, and in order (a plain "first" starting a new set waits).
      r.goes = t.sure && (r.point.strong || !r.point.restart);
      r.why = !t.title ? (t.why === "not-a-point" ? "AI: not a point" : "no title") : !t.sure ? t.held : !r.goes ? "plain first of a new set" : "";
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  const up = rows.filter((r) => r.goes).length;
  const asked = rows.filter((r) => r.why !== undefined).length;
  const html = `<!doctype html><meta charset="utf-8"><title>Sermon points replay</title>
<style>body{font:13px system-ui,sans-serif;margin:16px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f4f4f4;position:sticky;top:0}.y{color:#0a7a2f;font-weight:600}.n{color:#a15c00;font-weight:600}.h{color:#666;max-width:420px}</style>
<h1 style="font-size:18px">Sermon points replay</h1>
<p>${rows.length} points heard in ${(services ?? []).length} services. ${asked} titled: ${up} would go up by itself, ${asked - up} would wait for the operator.${asked < rows.length ? ` ${rows.length - asked} not reached in time; open with ?days= fewer to see them.` : ""}</p>
<table><tr><th>Church</th><th>Date</th><th>Min</th><th>Point</th><th>Signpost</th><th>Title</th><th>On screen</th><th>Heard</th></tr>
${rows
  .map(
    (r) =>
      `<tr><td>${escape(r.church)}</td><td>${r.date}</td><td>${r.minute}</td><td>${escape(r.point.label)}${r.point.restart ? " (new set)" : ""}${r.point.overview ? " (run-through)" : ""}</td><td>${r.point.strong ? "clear" : "plain"}</td><td>${escape(r.title ?? "")}</td><td class="${r.goes ? "y" : "n"}">${r.why === undefined ? "" : r.goes ? "by itself" : `waits: ${escape(r.why)}`}</td><td class="h">${escape(r.point.text.slice(0, 300))}</td></tr>`,
  )
  .join("\n")}
</table>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
