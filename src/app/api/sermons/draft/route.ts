import { after, NextResponse } from "next/server";
import { draftSermon, saveDraft } from "@/lib/summary/sermon";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Drafts a service's sermon summary. The console asks as a service ends and
// doesn't wait (the last words are still arriving, so it starts a little
// later). The Sermons page asks when a service never got one, and waits.
//
//   { service_id: "…" }             in the background
//   { service_id: "…", wait: true } answers when it's written

const LAST_WORDS_MS = 5000;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { service_id?: unknown; wait?: unknown };
  const serviceId = typeof body.service_id === "string" ? body.service_id : null;
  if (!serviceId) return NextResponse.json({ error: "Which service?" }, { status: 400 });

  const supabase = await supabaseServer();
  const { data: done } = await supabase.from("sermon_summaries").select("status, edited_at").eq("service_id", serviceId).maybeSingle();
  // A person has worked on it, or it's out: it stays as it is.
  if (done && (done.status === "published" || done.edited_at)) return NextResponse.json({ skipped: "kept" });

  const write = async () => {
    const source = await draftSermon(supabase, member.churchId, serviceId, new URL(req.url).origin);
    if (!source) return false;
    const { error } = await saveDraft(supabase, source);
    if (error) console.error("Sermon draft not saved:", error.message);
    return !error;
  };

  if (body.wait === true) {
    if (await write()) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "There wasn't a sermon to summarise in this service, or the summary couldn't be written just now." }, { status: 422 });
  }
  after(async () => {
    await new Promise((r) => setTimeout(r, LAST_WORDS_MS));
    await write();
  });
  return NextResponse.json({ queued: true }, { status: 202 });
}
