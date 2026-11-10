import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { emailMembers, startOfDay } from "@/lib/summary/member-email";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// A church admin has just approved a sermon: tell its members. Only that
// church's admins can ask, each sermon only goes out once, and a church
// emails its members once a day (lib/summary/member-email.ts).
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
  if (typeof id !== "string" || !id) return NextResponse.json({ error: "Which sermon?" }, { status: 400 });

  const supabase = await supabaseServer();
  const { data: sermon } = await supabase.from("sermon_summaries").select("church_id").eq("id", id).maybeSingle();
  if (!sermon) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: member } = await supabase.from("church_members").select("role, church_id").eq("user_id", user.id).maybeSingle();
  if (member?.role !== "admin" || member.church_id !== sermon.church_id) return NextResponse.json({ error: "Only a church admin can do this." }, { status: 403 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Not set up" }, { status: 500 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const sent = await emailMembers(admin, id);
  // Held: the church has emailed its members today already, so this one goes tomorrow morning with any others.
  let held = false;
  if (!sent) {
    const { count } = await admin.from("sermon_summaries").select("id", { count: "exact", head: true }).eq("church_id", sermon.church_id).gte("members_emailed_at", startOfDay());
    held = !!count;
  }
  return NextResponse.json({ sent, held });
}
