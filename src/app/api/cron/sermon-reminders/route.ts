import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/brand";
import { portalUrl } from "@/lib/portal";
import { supabaseServer } from "@/lib/supabase/server";
import { emailChurch } from "@/lib/summary/member-email";
import { sendEmail } from "@/lib/summary/send";
import { churchSummariesOff, draftAround } from "@/lib/summary/sermon";

// Vercel Cron, daily (vercel.json). Services whose console closed before asking
// for a summary get one now. A summary still waiting for approval after two
// days gets one reminder, to the church's admins. A platform admin can
// also open this address while signed in, to run it and read what happened.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const CATCH_UP_DAYS = 3;
/** How far back a platform admin can reach. */
const MOST_DAYS = 120;
/** No new service is started after this long, leaving time for those underway. */
const START_WITHIN_MS = 25_000;
/** Fewer lines than this is a sound check or a test: it shouldn't use up a place. */
const CATCH_UP_MIN_LINES = 40;

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: NextRequest) {
  // Vercel sends the project's CRON_SECRET; nobody else can start a run.
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret ?? ""}`);
  const fromCron = !!secret && given.length === wanted.length && timingSafeEqual(given, wanted);
  if (!fromCron) {
    const { data: admin } = await (await supabaseServer()).rpc("is_platform_admin");
    if (admin !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not set" }, { status: 500 });
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  // A platform admin can reach further back, for older sermons: ?days=60.
  const asked = fromCron ? NaN : Number(new URL(req.url).searchParams.get("days"));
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
  const candidates = (recent ?? []).filter((s) => !covered.has(s.id) && lines(s) >= CATCH_UP_MIN_LINES);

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
  await Promise.all(
    [...new Set(queue.map(dayOf))].map(async (day) => {
      for (const s of queue.filter((q) => dayOf(q) === day)) {
        if (covered.has(s.id) || Date.now() - started > START_WITHIN_MS) continue;
        const result = await draftAround(supabase, s.church_id, s.id, SITE_URL).catch((e): Awaited<ReturnType<typeof draftAround>> => ({ skip: `error: ${e}` }));
        for (const part of result.parts ?? []) covered.add(part);
        covered.add(s.id);
        if (result.settled) await supabase.from("services").update({ summary_skip: result.skip }).eq("id", s.id);
        const outcome = result.id ? `drafted ${result.id}` : (result.skip ?? "nothing");
        console.log(`Sermon catch-up ${s.id}: ${outcome}`);
        catchUp.push({ service: s.id, outcome });
      }
    }),
  );
  const left = queue.filter((s) => !covered.has(s.id)).length;

  const { data, error } = await supabase.rpc("sermon_reminders_due");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sent = 0;
  for (const r of (data ?? []) as { id: string; title: string; church_name: string; emails: string[] }[]) {
    const link = portalUrl(`/sermons/${r.id}`);
    try {
      await sendEmail(r.emails, {
        subject: `A sermon summary is waiting for approval at ${r.church_name}`,
        text: `"${r.title}" is ready for you to check. Nobody sees it until it's approved.\n\nReview it: ${link}`,
        html: `<p>&ldquo;${escape(r.title)}&rdquo; is ready for you to check. Nobody sees it until it&rsquo;s approved.</p><p><a href="${link}">Review it</a></p>`,
      });
      await supabase.from("sermon_summaries").update({ reminded_at: new Date().toISOString() }).eq("id", r.id);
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

  return NextResponse.json({ sent, membersEmailed, left, catchUp });
}
