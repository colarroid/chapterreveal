import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { LEGAL } from "@/lib/brand";
import { scoreServices, type DecisionRow, type GapRow, type LineRow, type PointRow, type ServiceRow, type VerseRow } from "@/lib/ops/service-report";
import { supabaseServer } from "@/lib/supabase/server";
import { kimiBalance, LOW_CREDIT } from "@/lib/ops/kimi-credit";
import { sendEmail } from "@/lib/summary/send";

// Twice a week, Thursday about 9 pm and Sunday about 5 pm Nigeria time,
// called by the database (pg_cron, migration 0082): every service since the
// last report, scored for what a church would notice going wrong (verses
// that flashed up, Auto's picks the operator replaced, references heard
// while Live or Auto was off, untitled sermon points, services left
// listening: lib/ops/service-report.ts), emailed to ReedArk's owner. Each
// service once, after it has ended. Read-only.
//
// Sends to LOGIN_ALERT_TO (comma-separated), or the contact address. Anyone
// can call it, but it runs at most once in 20 hours and says nothing back; a
// platform admin, signed in, sees the report as a page, and can add ?send=1
// to email it (with ?all=1, services already reported too).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const AT_MOST_EVERY_MS = 20 * 60 * 60_000;
/** Services started this far back are looked at (each reported once): past the longest gap between reports. */
const LOOK_BACK_MS = 8 * 24 * 60 * 60_000;
/** A service still listening, its last line this recent, waits for the next report. */
const STILL_ON_MS = 2 * 60 * 60_000;
const STATE = "service-report";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const mmss = (min: number) => `${Math.floor(min)}:${String(Math.round((min % 1) * 60)).padStart(2, "0")}`;

interface State {
  ranAt?: number;
  /** Services already reported (the latest 500). */
  reported?: string[];
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret ?? ""}`);
  const fromCron = !!secret && given.length === wanted.length && timingSafeEqual(given, wanted);
  const { data: isAdmin } = fromCron ? { data: false } : await (await supabaseServer()).rpc("is_platform_admin");
  const admin = isAdmin === true;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Not set up" }, { status: 500 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const to = (process.env.LOGIN_ALERT_TO ?? LEGAL.contactEmail).split(",").map((s) => s.trim()).filter(Boolean);

  const { data: saved } = await db.from("ops_state").select("value").eq("key", STATE).maybeSingle();
  const state = (saved?.value ?? {}) as State;
  const now = Date.now();
  if (!admin && !fromCron && state.ranAt && now - state.ranAt < AT_MOST_EVERY_MS) return NextResponse.json({ ok: true });
  const all = admin && req.nextUrl.searchParams.get("all") === "1";
  const reported = new Set(all ? [] : (state.reported ?? []));

  // The services of the last two days not reported yet.
  const { data: rows } = await db
    .from("services")
    .select("id, started_at, ended_at, audio_seconds, ui_stalls, churches(name)")
    .gte("started_at", new Date(now - LOOK_BACK_MS).toISOString())
    .order("started_at");
  const candidates = (rows ?? []).filter((r) => !reported.has(r.id));
  const ids = candidates.map((r) => r.id);
  const lastLineAt: Record<string, string | undefined> = {};
  for (const r of candidates) {
    const { data: last } = await db.from("transcript_segments").select("end_ms, start_ms").eq("service_id", r.id).order("seq", { ascending: false }).limit(1).maybeSingle();
    if (last) lastLineAt[r.id] = new Date(new Date(r.started_at).getTime() + (last.end_ms ?? last.start_ms ?? 0)).toISOString();
  }
  // Still going: next time.
  const done = candidates.filter((r) => r.ended_at || !lastLineAt[r.id] || now - new Date(lastLineAt[r.id]!).getTime() > STILL_ON_MS);
  const services: ServiceRow[] = done.map((r) => ({ id: r.id, church: (r.churches as unknown as { name: string } | null)?.name ?? "?", started_at: r.started_at, ended_at: r.ended_at, audio_seconds: r.audio_seconds, ui_stalls: r.ui_stalls }));

  const [verses, decisions, points] = ids.length
    ? await Promise.all([
        db.from("verses_shown").select("service_id, label, shown_at, source, to_screen_ms").in("service_id", ids).limit(10_000),
        db.from("auto_decisions").select("service_id, at, ref, outcome, reason, heard").in("service_id", ids).limit(10_000),
        db.from("sermon_point_events").select("service_id, at, kind, label, title, sure, why").in("service_id", ids).limit(10_000),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  // What was heard and when it wasn't, for the listening checks (lib/ops/service-report.ts listeningIssues).
  const doneIds = services.map((x) => x.id);
  const { data: gaps } = doneIds.length ? await db.from("listening_gaps").select("service_id, started_at, ended_at, reason, detail").in("service_id", doneIds).limit(5000) : { data: [] };
  const lines: LineRow[] = [];
  for (let from = 0; doneIds.length && from < 50_000; from += 1000) {
    const { data } = await db.from("transcript_segments").select("service_id, seq, text, created_at").in("service_id", doneIds).order("service_id").order("seq").range(from, from + 999);
    lines.push(...((data ?? []) as LineRow[]));
    if (!data || data.length < 1000) break;
  }
  const scores = scoreServices(services, (verses.data ?? []) as VerseRow[], (decisions.data ?? []) as DecisionRow[], (points.data ?? []) as PointRow[], lastLineAt, now, { gaps: (gaps ?? []) as GapRow[], lines });

  const problems = scores.reduce((n, s) => n + s.issues.length, 0);
  const subject = `ReedArk services: ${scores.length} service${scores.length === 1 ? "" : "s"}, ${problems ? `${problems} thing${problems === 1 ? "" : "s"} to look at` : "nothing went wrong"}`;
  const day = (iso: string) => new Date(iso).toUTCString().slice(0, 22);
  // What's left on Kimi's account (sermon points and titles, summaries, song search), and a nudge when it's low.
  const credit = await kimiBalance();
  const creditLine = credit === null ? "AI credit: couldn't be read." : `AI credit: $${credit.toFixed(2)}${credit < LOW_CREDIT ? ". Low: top up at platform.moonshot.ai before the next service." : "."}`;
  const html =
    `<p><b>${escape(subject)}</b></p>` +
    `<p style="margin:4px 0${credit !== null && credit < LOW_CREDIT ? ";color:#b42318" : ""}">${escape(creditLine)}</p>` +
    scores
      .map(
        (s) =>
          `<p style="margin:18px 0 4px"><b>${escape(s.church)}</b>, ${escape(day(s.started_at))} UTC: ${s.minutes} min, ${s.auto} verses by Auto${s.speedMs !== null ? ` (typically ${(s.speedMs / 1000).toFixed(1)} s from the words to the screen)` : ""}, ${s.operator} by the operator.</p>` +
          (s.issues.length
            ? `<ul style="margin:0">${s.issues.map((i) => `<li>${mmss(i.minute)}: ${escape(i.what)}</li>`).join("")}</ul>`
            : `<p style="margin:0;color:#0a7a2f">Nothing went wrong.</p>`),
      )
      .join("");
  const text = `${subject}\n${creditLine}\n\n${scores.map((s) => `${s.church}, ${day(s.started_at)} UTC: ${s.minutes} min, ${s.auto} by Auto${s.speedMs !== null ? ` (typically ${(s.speedMs / 1000).toFixed(1)} s to the screen)` : ""}, ${s.operator} by the operator.\n${s.issues.map((i) => `  ${mmss(i.minute)}: ${i.what}`).join("\n") || "  Nothing went wrong."}`).join("\n\n")}`;

  // The scheduled run (the database calls it without signing in, like the
  // sign-in check), or an admin asking for it with ?send=1. An admin just
  // looking changes nothing.
  const run = !admin || req.nextUrl.searchParams.get("send") === "1";
  const send = run && scores.length > 0;
  if (send) await sendEmail(to, { subject, text, html });
  if (run) {
    state.ranAt = now;
    state.reported = [...(state.reported ?? []), ...services.map((s) => s.id)].slice(-500);
    await db.from("ops_state").upsert({ key: STATE, value: state, updated_at: new Date().toISOString() });
  }
  if (admin) return new NextResponse(`<!doctype html><meta charset="utf-8"><title>Service report</title><body style="font:14px system-ui,sans-serif;margin:16px;max-width:900px">${html || "<p>No services to report.</p>"}${send ? `<p><i>Emailed to ${to.length} address${to.length === 1 ? "" : "es"}.</i></p>` : ""}</body>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  return NextResponse.json({ ok: true });
}
