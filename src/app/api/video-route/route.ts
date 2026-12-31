import { NextResponse } from "next/server";
import { NO_ROUTE, pickRoute, ROUTE_TTL_S } from "@/lib/live/video-route";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

// A short-lived password for the relay that takes a video to an output link
// on another network (lib/live/video-route.ts). Only for signed-in members of
// a church: what the relay carries is paid for. Its key stays on the server.
// Not set up, or not answering: no backup, and videos play on the same
// network as before.

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = process.env.TURN_KEY_ID;
  const key = process.env.TURN_KEY_API_TOKEN;
  if (!id || !key) return NextResponse.json(NO_ROUTE);

  const supabase = await supabaseServer();
  const { data: member } = await supabase.from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "No church" }, { status: 403 });

  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: ROUTE_TTL_S }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error("Video relay refused", res.status);
      return NextResponse.json(NO_ROUTE);
    }
    return NextResponse.json(pickRoute(await res.json()));
  } catch (e) {
    console.error("Video relay not answering", e instanceof Error ? e.name : e);
    return NextResponse.json(NO_ROUTE);
  }
}
