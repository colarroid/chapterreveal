import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/brand";
import { sendEmail } from "@/lib/summary/send";

// Vercel Cron, daily (vercel.json). A sermon summary still waiting for approval
// after two days gets one reminder, to everyone who can approve it.
export const maxDuration = 120;

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: NextRequest) {
  // Vercel sends the project's CRON_SECRET; nobody else can start a run.
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not set" }, { status: 500 });
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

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
  return NextResponse.json({ sent });
}
