import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// A church member deletes their own account: the person signed in, nobody
// else. Their name, the churches they joined and what they saved go with it.
// Someone on a church's media team can't do it here: their church's services
// and settings are tied to the account, so that's for us to sort out with them.
export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const supabase = await supabaseServer();
  const { data: team } = await supabase.from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (team) return NextResponse.json({ error: "You're on a church's media team, so this account can't be deleted here. Contact us and we'll help." }, { status: 409 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Account delete: SUPABASE_SERVICE_ROLE_KEY is not set");
    return NextResponse.json({ error: "Your account couldn't be deleted just now. Please contact us." }, { status: 500 });
  }
  const { error } = await createClient(url, serviceKey, { auth: { persistSession: false } }).auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Account delete failed:", error.message);
    return NextResponse.json({ error: "Your account couldn't be deleted just now. Please contact us." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
