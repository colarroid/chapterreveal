import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { portalUrl } from "@/lib/portal";
import { supabaseServer } from "@/lib/supabase/server";
import { emailChurch } from "@/lib/summary/member-email";
import { sendEmail } from "@/lib/summary/send";
import { remindJoinRequests } from "@/lib/ops/join-reminders-send";
import { churchSummariesOff, draftAround } from "@/lib/summary/sermon";

// Hourly, called by the database (pg_cron, migration 0114), like the sign-in
// check: Vercel's daily cron for this never ran, and 38 of 51 sermons in the
// 30 days to 2026-12-07 had no summary. Every service that ended with a
// sermon in it gets one, however it ended: End pressed, silence, the console
// closed or left open (closed later by the database). Anyone can call it,
// but it runs at most once in 50 minutes and says nothing back; a platform
// admin, signed in, sees what happened.
//
// Once a day (the 08:00 UTC run): a summary still waiting for approval after
// two days gets a reminder to the church's admins, one email a church,
// approved sermons members weren't told about are emailed, and join requests
// still waiting are reminded and, after a week, sent to ReedArk.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** How far back a sermon is still summarised. */
const CATCH_UP_DAYS = 31;
/** How far back a platform admin can reach. */
const MOST_DAYS = 120;
/** No new draft is started after this long: one can take up to 4 minutes, and the run has 5. */
const START_WITHIN_MS = 60_000;
/** Drafts written at once. All at once (30 on the first run, 2026-12-07) and most came back unwritten. */
const AT_ONCE = 4;
/** Fewer lines than this is a sound check or a test: it shouldn't use up a place. */
const CATCH_UP_MIN_LINES = 40;
/** A sermon whose summary couldn't be written (the AI down, say) is tried this many times, an hour apart. */
const MOST_TRIES = 3;
const AT_MOST_EVERY_MS = 50 * 60_000;
/** The once-a-day emails go on the run in this hour (UTC). */
const EMAIL_HOUR_UTC = 8;
const STATE = "sermon-catch-up";

interface State {
  ranAt?: number;
  /** Failed drafts so far, by service. */
  tries?: Record<string, number>;
  /** Why each last failed (the AI's answer), to read when checking. */
  why?: Record<string, string>;
  /** The day (YYYY-MM-DD) the daily emails last went. */
  emailedOn?: string;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: NextRequest) {
  // Vercel sends the project's CRON_SECRET; a platform admin can run it, and read what happened.
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret ?? ""}`);
  const fromCron = !!secret && given.length === wanted.length && timingSafeEqual(given, wanted);
  const { data: isAdmin } = fromCron ? { data: false } : await (await supabaseServer()).rpc("is_platform_admin");
  const admin = isAdmin === true;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not set" }, { status: 500 });
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Anyone else (the database's hourly call): at most once in 50 minutes, and nothing said back.
  const { data: saved } = await supabase.from("ops_state").select("value").eq("key", STATE).maybeSingle();
  const state = (saved?.value ?? {}) as State;
  const now = Date.now();
  const quiet = !admin && !fromCron;
  if (quiet && state.ranAt && now - state.ranAt < AT_MOST_EVERY_MS) return NextResponse.json({ ok: true });
  state.ranAt = now;
  state.tries ??= {};
  const save = () => supabase.from("ops_state").upsert({ key: STATE, value: state, updated_at: new Date().toISOString() });
  await save();

  // A platform admin can reach further back, for older sermons: ?days=60.
  const asked = admin ? Number(new URL(req.url).searchParams.get("days")) : NaN;
  const days = asked > 0 ? Math.min(asked, MOST_DAYS) : CATCH_UP_DAYS;

  // Newest first, leaving out what's too short to be a sermon and what's been settled.
  const { data: recent } = await supabase
    .from("services")
    .select("id, church_id, started_at, transcript_segments(count)")
    .not("ended_at", "is", null)
    .is("summary_skip", null)
    .gte("started_at", new Date(Date.now() - days * 86_400_000).toISOString())
    .order("started_at", { ascending: false });
  const { data: done } = await supabase.from("sermon_summaries").select("service_id, part_ids");
  const covered = new Set((done ?? []).flatMap((s) => [s.service_id as string, ...(s.part_ids as string[])]));
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;
  const tries = state.tries;
  const candidates = (recent ?? []).filter((s) => !covered.has(s.id) && lines(s) >= CATCH_UP_MIN_LINES && (tries[s.id] ?? 0) < MOST_TRIES);

  // A church without summaries yet takes no place in the queue.
  const churchIds = [...new Set(candidates.map((s) => s.church_id as string))];
  const allowed = new Set((await Promise.all(churchIds.map(async (id) => ((await churchSummariesOff(supabase, id)) ? null : id)))).filter(Boolean));
  const queue = candidates.filter((s) => allowed.has(s.church_id));

  // One service at a time within a church's day, as joining its neighbours can
  // cover the next one; every other day and church side by side, so older
  // sermons all go at once. No new one after a while, so the job ends in time:
  // whatever's left waits for the next run.
  const dayOf = (s: { church_id: string; started_at: string }) => `${s.church_id}|${s.started_at.slice(0, 10)}`;
  const started = Date.now();
  const catchUp: { service: string; outcome: string }[] = [];
  // A few church-days at a time, each one service after another.
  const pending = [...new Set(queue.map(dayOf))];
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, pending.length) }, async () => {
      for (let day = pending.shift(); day; day = pending.shift()) for (const s of queue.filter((q) => dayOf(q) === day)) {
        if (covered.has(s.id) || Date.now() - started > START_WITHIN_MS) continue;
        const result = await draftAround(supabase, s.church_id, s.id).catch((e): Awaited<ReturnType<typeof draftAround>> => ({ skip: `error: ${e}` }));
        for (const part of result.parts ?? []) covered.add(part);
        covered.add(s.id);
        if (result.settled) await supabase.from("services").update({ summary_skip: result.skip }).eq("id", s.id);
        // Not written and not settled (the AI didn't answer, say): tried again next hour, a few times.
        else if (!result.id) {
          tries[s.id] = (tries[s.id] ?? 0) + 1;
          (state.why ??= {})[s.id] = (result.skip ?? "nothing").slice(0, 160);
        }
        const outcome = result.id ? `drafted ${result.id}` : (result.skip ?? "nothing");
        console.log(`Sermon catch-up ${s.id}: ${outcome}`);
        catchUp.push({ service: s.id, outcome });
      }
    }),
  );
  const left = queue.filter((s) => !covered.has(s.id)).length;
  // Only the services still in reach are remembered.
  const inReach = new Set((recent ?? []).map((s) => s.id as string));
  for (const id of Object.keys(tries)) if (!inReach.has(id)) delete tries[id];
  for (const id of Object.keys(state.why ?? {})) if (!(id in tries)) delete state.why![id];
  await save();

  // The daily emails: once a day, on the 08:00 UTC run (or when a platform admin runs it).
  const today = new Date(now).toISOString().slice(0, 10);
  const emailsDue = admin || fromCron || (new Date(now).getUTCHours() === EMAIL_HOUR_UTC && state.emailedOn !== today);
  if (!emailsDue) return quiet ? NextResponse.json({ ok: true }) : NextResponse.json({ left, catchUp });
  state.emailedOn = today;
  await save();

  const { data, error } = await supabase.rpc("sermon_reminders_due");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // One email a church, however many are waiting (a church catching up on several sermons gets one).
  const byChurch = new Map<string, { church: string; emails: string[]; items: { id: string; title: string }[] }>();
  for (const r of (data ?? []) as { id: string; title: string; church_name: string; emails: string[] }[]) {
    const key = `${r.church_name}|${[...r.emails].sort().join(",")}`;
    const entry = byChurch.get(key) ?? { church: r.church_name, emails: r.emails, items: [] };
    entry.items.push({ id: r.id, title: r.title });
    byChurch.set(key, entry);
  }
  let sent = 0;
  for (const { church, emails, items } of byChurch.values()) {
    const one = items.length === 1;
    const list = items.map((i) => ({ ...i, link: portalUrl(`/sermons/${i.id}`) }));
    try {
      await sendEmail(emails, {
        subject: one ? `A sermon summary is waiting for approval at ${church}` : `${items.length} sermon summaries are waiting for approval at ${church}`,
        text: `${one ? `"${items[0].title}" is` : "These are"} ready for you to check. Nobody sees ${one ? "it" : "them"} until ${one ? "it's" : "they're"} approved.\n\n${list.map((i) => `${i.title}: ${i.link}`).join("\n")}`,
        html: `<p>${one ? `&ldquo;${escape(items[0].title)}&rdquo; is` : "These are"} ready for you to check. Nobody sees ${one ? "it" : "them"} until ${one ? "it&rsquo;s" : "they&rsquo;re"} approved.</p><ul>${list.map((i) => `<li><a href="${i.link}">${escape(i.title)}</a></li>`).join("")}</ul>`,
      });
      await supabase.from("sermon_summaries").update({ reminded_at: new Date().toISOString() }).in("id", items.map((i) => i.id));
      sent++;
    } catch (e) {
      console.error("Sermon reminder failed:", e);
    }
  }

  // Approved sermons members haven't been told about: ones held because their
  // church had already emailed that day, and ones whose email didn't go at
  // the time. One email per church, with all of them.
  const { data: untold } = await supabase
    .from("sermon_summaries")
    .select("church_id")
    .eq("status", "published")
    .is("members_emailed_at", null)
    .gte("published_at", new Date(Date.now() - CATCH_UP_DAYS * 86_400_000).toISOString());
  let membersEmailed = 0;
  for (const church of new Set((untold ?? []).map((s) => s.church_id as string))) membersEmailed += await emailChurch(supabase, church);

  // Join requests still waiting: the admins reminded, ReedArk told after a week (lib/ops/join-reminders.ts).
  const joins = await remindJoinRequests(supabase).catch((e: unknown) => {
    console.error("Join request reminders:", e);
    return { reminded: 0, escalated: 0 };
  });

  return quiet ? NextResponse.json({ ok: true }) : NextResponse.json({ sent, membersEmailed, joins, left, catchUp });
}
