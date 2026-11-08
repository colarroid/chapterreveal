import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { APP_HOST } from "@/lib/app-host";
import { isPortalHost, mainHostOf, portalHostOf } from "@/lib/portal";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// The platform and the console are on different addresses, so they don't
// share a sign-in. This makes a one-time sign-in link for the admin asking,
// which signs them in on the other address as they arrive and can't be used
// twice: Launch console on the platform, Church admin in the console's menu.
// Nothing is sent to anyone.
export async function POST(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("host");
  if (!host) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const toConsole = isPortalHost(host);

  const user = await getSessionUser();
  if (!user?.email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("role").eq("user_id", user.id).maybeSingle();
  if (member?.role !== "admin") return NextResponse.json({ error: "Only a church admin can do this." }, { status: 403 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("Launch console: SUPABASE_SERVICE_ROLE_KEY is not set");
    return NextResponse.json({ error: "Couldn't open the console just now." }, { status: 500 });
  }
  const { data, error } = await createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } }).auth.admin.generateLink({ type: "magiclink", email: user.email });
  const token = data?.properties?.hashed_token;
  if (error || !token) {
    console.error("Launch console:", error);
    return NextResponse.json({ error: "Couldn't open the console just now." }, { status: 500 });
  }
  // The sign-in link's usual landing page signs them in, then opens the console or the platform's home.
  const there = toConsole ? (APP_HOST ?? mainHostOf(host)) : portalHostOf(host);
  return NextResponse.json({ url: `${url.protocol}//${there}/auth/callback?token_hash=${encodeURIComponent(token)}&type=magiclink&next=${toConsole ? "/scriptures" : "/"}` });
}
