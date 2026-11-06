import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/brand";
import { supabaseServer } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/summary/send";
import { draftAround } from "@/lib/summary/sermon";

// Vercel Cron, daily (vercel.json). Services whose console closed before asking
// for a summary get one now. A summary still waiting for approval after two
// days gets one reminder, to everyone who can approve it. A platform admin can
// also open this address while signed in, to run it and read what happened.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const CATCH_UP_DAYS = 3;
/** At most this many a run, so the job ends in time: the rest wait for tomorrow. */
const CATCH_UP_MOST = 8;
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

  // Newest first, leaving out what's too short to be a sermon.
  const { data: recent } = await supabase
    .from("services")
    .select("id, church_id, transcript_segments(count)")
    .not("ended_at", "is", null)
    .gte("started_at", new Date(Date.now() - CATCH_UP_DAYS * 86_400_000).toISOString())
    .order("started_at", { ascending: false });
  const { data: done } = await supabase.from("sermon_summaries").select("service_id, part_ids").gte("created_at", new Date(Date.now() - (CATCH_UP_DAYS + 2) * 86_400_000).toISOString());
  const covered = new Set((done ?? []).flatMap((s) => [s.service_id as string, ...(s.part_ids as string[])]));
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;
  const waiting = (recent ?? []).filter((s) => !covered.has(s.id) && lines(s) >= CATCH_UP_MIN_LINES).slice(0, CATCH_UP_MOST);
  // Each one's outcome goes in the log and the answer, so a failure says why.
  const catchUp = await Promise.all(
    waiting.map(async (s) => {
      const result = await draftAround(supabase, s.church_id, s.id, SITE_URL).catch((e) => ({ id: undefined, skip: `error: ${e}` }));
      const outcome = result.id ? `drafted ${result.id}` : (result.skip ?? "nothing");
      console.log(`Sermon catch-up ${s.id}: ${outcome}`);
      return { service: s.id, outcome };
    }),
  );

  const { data, error } = await supabase.rpc("sermon_reminders_due");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sent = 0;
  for (const r of (data ?? []) as { id: string; title: string; church_name: string; emails: string[] }[]) {
    const link = `${SITE_URL}/sermons/${r.id}`;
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
  return NextResponse.json({ sent, catchUp });
}
