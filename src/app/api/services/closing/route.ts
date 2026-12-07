import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";

// The listening console's tab or browser is closing (sent with
// navigator.sendBeacon as the page goes): the service is marked, and the
// database ends it if nothing is heard after (close_stale_services_all,
// migration 0113). A reload sends this too, then listens again, so it isn't
// ended here.
//
//   { service_id: "…" }

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { service_id?: unknown };
  if (typeof body.service_id !== "string" || !body.service_id) return NextResponse.json({ error: "Which service?" }, { status: 400 });
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("services")
    .update({ closing_at: new Date().toISOString() })
    .eq("id", body.service_id)
    .eq("church_id", member.churchId)
    .is("ended_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
