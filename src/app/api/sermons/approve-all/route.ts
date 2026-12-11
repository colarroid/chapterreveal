import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { emailChurch } from "@/lib/summary/member-email";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Approves every summary waiting in this church at once (the Sermons page's
// Approve all), for a pastor or admin who may approve. A summary with no
// preacher takes the name given; one still missing its title or overview
// stays waiting. Members then get one email with the new ones (the same
// once-a-day email as a single approval, lib/summary/member-email.ts).
//
//   { preacher?: "Pastor …" }  →  { approved, skipped, sent }

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const supabase = await supabaseServer();
  const { data: canApprove } = await supabase.rpc("can_approve_sermons", { p_church: member.churchId });
  if (canApprove !== true) return NextResponse.json({ error: "Only your pastor or a church admin can approve sermons." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { preacher?: unknown };
  const preacher = typeof body.preacher === "string" ? body.preacher.trim().slice(0, 120) : "";

  const { data: drafts, error } = await supabase.from("sermon_summaries").select("id, title, overview, preacher").eq("church_id", member.churchId).eq("status", "draft");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const now = new Date().toISOString();
  let approved = 0;
  let skipped = 0;
  for (const d of drafts ?? []) {
    const name = (d.preacher as string | null)?.trim() || preacher;
    if (!name || !(d.title as string)?.trim() || !(d.overview as string)?.trim()) {
      skipped += 1;
      continue;
    }
    const { error: e } = await supabase
      .from("sermon_summaries")
      .update({ status: "published", preacher: name, published_at: now, published_by: member.userId, updated_at: now })
      .eq("id", d.id)
      .eq("status", "draft");
    if (e) skipped += 1;
    else approved += 1;
  }

  let sent = 0;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // If this doesn't go now, the daily job sends it.
  if (approved && url && serviceKey) sent = await emailChurch(createClient(url, serviceKey, { auth: { persistSession: false } }), member.churchId).catch(() => 0);
  return NextResponse.json({ approved, skipped, sent });
}
