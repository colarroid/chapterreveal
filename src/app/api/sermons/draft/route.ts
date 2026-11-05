import { after, NextResponse } from "next/server";
import { draftAround, draftSermon, saveDraft, summariesCovering } from "@/lib/summary/sermon";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Drafts a sermon summary.
//
// The console asks as a service ends and doesn't wait (the last words are
// still arriving, so it starts a little later). A service page opened with no
// summary asks too, and waits: that's a service whose console closed before
// it could ask, or one from before summaries.
//
//   { service_id: "…", wait?: true }
//
// Joining parts or taking one out asks for exactly the services chosen. This
// replaces any draft they're in, so only an approver can replace one that's
// been edited, and a published one has to be unpublished first.
//
//   { service_ids: ["…", "…"] }

const LAST_WORDS_MS = 5000;

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { service_id?: unknown; service_ids?: unknown; wait?: unknown };
  const origin = new URL(req.url).origin;
  const supabase = await supabaseServer();

  if (Array.isArray(body.service_ids)) {
    const ids = [...new Set(body.service_ids.filter(isId))].slice(0, 12);
    if (!ids.length) return NextResponse.json({ error: "Which services?" }, { status: 400 });
    const covering = await summariesCovering(supabase, member.churchId, ids);
    if (covering.some((s) => s.status === "published")) return NextResponse.json({ error: "One of these is already approved. Unpublish it first." }, { status: 409 });
    if (covering.some((s) => s.edited_at)) {
      const { data: canApprove } = await supabase.rpc("can_approve_sermons", { p_church: member.churchId });
      if (canApprove !== true) return NextResponse.json({ error: "Only your pastor or a church admin can rewrite this." }, { status: 403 });
    }
    const source = await draftSermon(supabase, member.churchId, ids, origin);
    if ("skip" in source) return NextResponse.json({ error: source.skip }, { status: 422 });
    const { id, error } = await saveDraft(supabase, source, covering);
    if (error) return NextResponse.json({ error }, { status: 500 });
    return NextResponse.json({ id });
  }

  const serviceId = isId(body.service_id) ? body.service_id : null;
  if (!serviceId) return NextResponse.json({ error: "Which service?" }, { status: 400 });
  if (body.wait === true) {
    const { id, skip } = await draftAround(supabase, member.churchId, serviceId, origin);
    return id ? NextResponse.json({ id }) : NextResponse.json({ error: skip }, { status: 422 });
  }
  after(async () => {
    await new Promise((r) => setTimeout(r, LAST_WORDS_MS));
    await draftAround(supabase, member.churchId, serviceId, origin);
  });
  return NextResponse.json({ queued: true }, { status: 202 });
}
