import { after, NextResponse } from "next/server";
import { partsAround } from "@/lib/summary/sermon-check";
import { draftSermon, saveDraft, summariesCovering } from "@/lib/summary/sermon";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Drafts a sermon summary.
//
// The console asks as a service ends and doesn't wait (the last words are
// still arriving, so it starts a little later). Services just before or after
// it, when it was stopped and started again, are joined to it as one sermon.
// Anything a person has edited or published stays as it is.
//
//   { service_id: "…" }
//
// The Sermons page asks for exactly the services a person chose, and waits.
// This replaces any draft they're in, so only an approver can replace one
// that's been edited, and a published one has to be unpublished first.
//
//   { service_ids: ["…", "…"] }

const LAST_WORDS_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { service_id?: unknown; service_ids?: unknown };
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
  after(async () => {
    await new Promise((r) => setTimeout(r, LAST_WORDS_MS));
    const { data: service } = await supabase.from("services").select("started_at").eq("id", serviceId).eq("church_id", member.churchId).maybeSingle();
    if (!service) return;
    const started = new Date(service.started_at).getTime();
    const { data: nearby } = await supabase
      .from("services")
      .select("id, started_at, ended_at")
      .eq("church_id", member.churchId)
      .gte("started_at", new Date(started - DAY_MS).toISOString())
      .lte("started_at", new Date(started + DAY_MS).toISOString());
    const around = partsAround(nearby ?? [], serviceId);
    const covering = await summariesCovering(supabase, member.churchId, around);
    const kept = covering.filter((s) => s.status === "published" || s.edited_at);
    const taken = new Set(kept.flatMap((s) => [s.service_id, ...s.part_ids]));
    if (taken.has(serviceId)) return;
    const source = await draftSermon(supabase, member.churchId, around.filter((id) => !taken.has(id)), origin);
    if ("skip" in source) return;
    const { error } = await saveDraft(supabase, source, covering.filter((s) => !kept.includes(s)));
    if (error) console.error("Sermon draft not saved:", error);
  });
  return NextResponse.json({ queued: true }, { status: 202 });
}
