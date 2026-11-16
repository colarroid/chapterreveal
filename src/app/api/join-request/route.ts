import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { APP_HOST } from "@/lib/app-host";
import { APP_NAME, SITE_URL } from "@/lib/brand";
import { sendEmail } from "@/lib/summary/send";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Someone setting up a church found theirs already on ReedArk and asked to
// join it (migration 0077). The request is recorded as them, then the
// church's admins are emailed so someone approves it in Settings, Media
// team. A failed email doesn't undo the request: admins also see it there.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { churchId } = (await req.json().catch(() => ({}))) as { churchId?: unknown };
  if (typeof churchId !== "string" || !/^[0-9a-f-]{36}$/i.test(churchId)) return NextResponse.json({ error: "Which church?" }, { status: 400 });

  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("request_to_join", { p_church: churchId });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    try {
      const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
      const [{ data: church }, { data: admins }, { data: profile }] = await Promise.all([
        admin.from("churches").select("name").eq("id", churchId).maybeSingle(),
        admin.from("church_members").select("user_id").eq("church_id", churchId).eq("role", "admin"),
        admin.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle(),
      ]);
      const emails: string[] = [];
      for (const a of admins ?? []) {
        const { data } = await admin.auth.admin.getUserById(a.user_id as string);
        if (data.user?.email) emails.push(data.user.email);
      }
      if (church && emails.length) {
        const who = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim();
        const named = who ? `${who} (${user.email})` : user.email;
        const link = `${APP_HOST ? `https://${APP_HOST}` : SITE_URL}/settings#team`;
        await sendEmail(emails, {
          subject: `${who || user.email} asked to join ${church.name} on ${APP_NAME}`,
          text: `${named} asked to join ${church.name}'s media team on ${APP_NAME}.\n\nApprove or decline in Settings, Media team:\n${link}\n\nApproved, they join as an operator. If you don't know them, decline.`,
          html: `<p>${esc(named)} asked to join <b>${esc(church.name)}</b>'s media team on ${APP_NAME}.</p><p><a href="${link}">Approve or decline in Settings, Media team</a></p><p style="color:#666">Approved, they join as an operator. If you don't know them, decline.</p>`,
        });
      }
    } catch (e) {
      console.error("Join request email:", e);
    }
  }
  return NextResponse.json({ ok: true });
}
