import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { after, NextResponse, type NextRequest } from "next/server";
import { LEGAL } from "@/lib/brand";
import { AUTH_SQL, findings, verdict, type AuthRow } from "@/lib/ops/login-alert";
import { checkKimi } from "@/lib/ops/kimi-health";
import { supabaseServer } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/summary/send";

// Hourly, called by the database (pg_cron, migration 0080): reads the last
// 15 minutes of Supabase's sign-in logs (a sample of each hour: reading the
// whole hour, every hour, used most of the plan's log-query allowance) and emails ReedArk's owner when something
// crosses a line (lib/ops/login-alert.ts): wrong passwords, a sign-up flood,
// churches being rate limited, a stuck browser. Read-only: it never blocks
// or changes anything.
//
// Needs, in Vercel: SUPABASE_ACCESS_TOKEN (a Supabase personal access token,
// for the logs), and optionally LOGIN_ALERT_TO (comma-separated; otherwise
// the contact address). Anyone can call it, but it runs at most once in 50
// minutes and says nothing back; a platform admin, signed in, sees what it
// found, and can add ?test=1 to send a test email.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The sample of each hour read: a quarter, with the lines scaled to it (lib/ops/login-alert.ts). */
const WINDOW_MS = 15 * 60_000;
const AT_MOST_EVERY_MS = 50 * 60_000;
/** The same alert again only after this long. */
const REPEAT_MS = 3 * 60 * 60_000;
/** "The check can't read the logs" at most once a day. */
const BROKEN_REPEAT_MS = 24 * 60 * 60_000;
const STATE = "login-alert";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const hhmm = (s: string) => `${String(s).replace("T", " ").slice(11, 16)} UTC`;

interface State {
  ranAt?: number;
  /** When each alert was last sent, by its key. */
  sent?: Record<string, number>;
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
  state.ranAt = now;
  state.sent ??= {};
  for (const [k, at] of Object.entries(state.sent)) if (now - at > BROKEN_REPEAT_MS) delete state.sent[k];
  const save = () => db.from("ops_state").upsert({ key: STATE, value: state, updated_at: new Date().toISOString() });

  if (admin && req.nextUrl.searchParams.get("test") === "1") {
    await sendEmail(to, { subject: "ReedArk sign-in alert: test", text: "The hourly sign-in check can email you. Nothing is wrong.", html: "<p>The hourly sign-in check can email you. Nothing is wrong.</p>" });
    return NextResponse.json({ ok: true, sentTo: to.length });
  }

  // The AI, looked at in the same hourly run (lib/ops/kimi-health.ts).
  after(checkKimi);

  // The logs, through Supabase's Management API (".../endpoints/logs":
  // "logs.all" was retired and answers 410).
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = new URL(url).hostname.split(".")[0];
  let rows: AuthRow[] | null = null;
  let problem = "";
  if (!token) problem = "SUPABASE_ACCESS_TOKEN is not set in Vercel";
  else {
    const q = new URLSearchParams({ sql: AUTH_SQL, iso_timestamp_start: new Date(now - WINDOW_MS).toISOString(), iso_timestamp_end: new Date(now).toISOString() });
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/analytics/endpoints/logs?${q}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { result?: AuthRow[]; error?: unknown } | null;
    if (!res?.ok || !Array.isArray(body?.result)) problem = `Supabase answered ${res?.status ?? "nothing"}${body?.error ? `: ${JSON.stringify(body.error).slice(0, 200)}` : ""}`;
    else rows = body.result;
  }

  if (!rows) {
    // Say once a day that the check isn't working, rather than staying silent.
    if (!state.sent.broken || now - state.sent.broken > BROKEN_REPEAT_MS) {
      state.sent.broken = now;
      await sendEmail(to, {
        subject: "ReedArk sign-in alert: the hourly check can't read the logs",
        text: `The hourly sign-in check couldn't read Supabase's logs. ${problem}.`,
        html: `<p>The hourly sign-in check couldn't read Supabase's logs.</p><p>${escape(problem)}.</p>`,
      }).catch((e) => console.error("login alert:", e));
    }
    await save();
    return NextResponse.json(admin ? { ok: false, problem } : { ok: true });
  }

  const found = findings(rows, WINDOW_MS / 3_600_000);
  const fresh = found.filter((f) => !state.sent![f.key] || now - state.sent![f.key] > REPEAT_MS);
  if (fresh.length) {
    const table = fresh.flatMap((f) => f.rows.map((r) => [f.what, `${r.path}${r.code ? ` (${r.code})` : ""}`, String(r.n), r.ip, hhmm(r.first), hhmm(r.last)]));
    const head = ["What", "Request", "Count", "Address", "First", "Last"];
    const said = `${fresh.map((f) => f.what).join("; ")}, in the last 15 minutes.`;
    await sendEmail(to, {
      subject: `ReedArk sign-in alert: ${fresh[0].what.toLowerCase()}`,
      text: `ReedArk sign-in alert\n\n${said}\n\n${[head, ...table].map((r) => r.join(" | ")).join("\n")}\n\n${verdict(fresh)}`,
      html:
        `<p><b>ReedArk sign-in alert</b></p><p>${escape(said)}</p>` +
        `<table style="border-collapse:collapse;font-size:13px">${[head, ...table].map((r, i) => `<tr>${r.map((c) => `<${i ? "td" : "th"} style="padding:3px 10px;border-bottom:1px solid #ddd;text-align:left">${escape(c)}</${i ? "td" : "th"}>`).join("")}</tr>`).join("")}</table>` +
        `<p>${escape(verdict(fresh))}</p>`,
    });
    for (const f of fresh) state.sent[f.key] = now;
  }
  await save();
  return NextResponse.json(admin ? { ok: true, rows: rows.length, found, emailed: fresh.map((f) => f.key) } : { ok: true });
}
