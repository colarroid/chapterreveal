import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_HOST } from "@/lib/app-host";
import { APP_NAME, LEGAL, SITE_URL } from "@/lib/brand";
import { sendEmail } from "@/lib/summary/send";
import { joinActions } from "./join-reminders";

// Sends what lib/ops/join-reminders.ts says is due, with the service role:
// a reminder to a church's admins, and one email to ReedArk listing the
// requests nobody has answered in a week (or that have no admin to email).

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "never");

interface Person {
  name: string;
  email: string | null;
  lastSignIn: string | null;
}

async function person(db: SupabaseClient, id: string): Promise<Person> {
  const [{ data: profile }, { data: user }] = await Promise.all([db.from("profiles").select("first_name, last_name").eq("id", id).maybeSingle(), db.auth.admin.getUserById(id)]);
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim();
  return { name, email: user.user?.email ?? null, lastSignIn: user.user?.last_sign_in_at ?? null };
}

/** Reminds admins and tells ReedArk, as due. How many of each went. */
export async function remindJoinRequests(db: SupabaseClient, now = Date.now()): Promise<{ reminded: number; escalated: number }> {
  const { data: rows, error } = await db.from("join_requests").select("id, church_id, user_id, created_at, reminded_at, escalated_at, churches(name)");
  if (error || !rows?.length) return { reminded: 0, escalated: 0 };
  const link = `${APP_HOST ? `https://${APP_HOST}` : SITE_URL}/settings#team`;
  const stuck: string[] = [];
  const stuckIds: string[] = [];
  let reminded = 0;

  for (const r of rows as unknown as { id: string; church_id: string; user_id: string; created_at: string; reminded_at: string | null; escalated_at: string | null; churches: { name: string } | null }[]) {
    const church = r.churches?.name ?? "their church";
    const { data: adminRows } = await db.from("church_members").select("user_id").eq("church_id", r.church_id).eq("role", "admin");
    const admins = await Promise.all((adminRows ?? []).map((a) => person(db, a.user_id as string)));
    const emails = admins.map((a) => a.email).filter((e): e is string => !!e);
    const due = joinActions({ ...r, adminEmails: emails.length }, now);
    if (!due.remind && !due.escalate) continue;
    const asker = await person(db, r.user_id);
    const who = asker.name || asker.email || "Someone";
    const named = asker.name && asker.email ? `${asker.name} (${asker.email})` : who;

    if (due.remind) {
      try {
        await sendEmail(emails, {
          subject: `Reminder: ${who} is still waiting to join ${church} on ${APP_NAME}`,
          text: `${named} asked to join ${church}'s media team on ${APP_NAME} on ${day(r.created_at)}, and is still waiting: they can't use ${APP_NAME} until someone answers.\n\nApprove or decline in Settings, Media team:\n${link}\n\nApproved, they join as an operator. If you don't know them, decline.`,
          html: `<p>${esc(named)} asked to join <b>${esc(church)}</b>'s media team on ${APP_NAME} on ${day(r.created_at)}, and is still waiting: they can't use ${APP_NAME} until someone answers.</p><p><a href="${link}">Approve or decline in Settings, Media team</a></p><p style="color:#666">Approved, they join as an operator. If you don't know them, decline.</p>`,
        });
        await db.from("join_requests").update({ reminded_at: new Date(now).toISOString() }).eq("id", r.id);
        reminded++;
      } catch (e) {
        console.error("Join request reminder:", e);
      }
    }

    if (due.escalate) {
      const adminList = admins.length ? admins.map((a) => `${a.name || "(no name)"} <${a.email ?? "no email"}>, last signed in ${day(a.lastSignIn)}`).join("; ") : "no admin";
      stuck.push(`${named} → ${church}. Asked ${day(r.created_at)}; reminder ${r.reminded_at || due.remind ? "sent" : "not sent"}. Admins: ${adminList}.`);
      stuckIds.push(r.id);
    }
  }

  if (!stuck.length) return { reminded, escalated: 0 };
  const to = (process.env.LOGIN_ALERT_TO ?? LEGAL.contactEmail).split(",").map((s) => s.trim()).filter(Boolean);
  try {
    await sendEmail(to, {
      subject: `${APP_NAME}: ${stuck.length === 1 ? "a join request" : `${stuck.length} join requests`} nobody has answered`,
      text: `${stuck.length === 1 ? "This person is" : "These people are"} waiting to join a church, and its admins haven't answered (or it has none to ask). They can't use ${APP_NAME} meanwhile.\n\n${stuck.join("\n\n")}\n\nReach the church's admin, or add them to the church yourself.`,
      html: `<p>${stuck.length === 1 ? "This person is" : "These people are"} waiting to join a church, and its admins haven't answered (or it has none to ask). They can't use ${APP_NAME} meanwhile.</p><ul>${stuck.map((s) => `<li>${esc(s)}</li>`).join("")}</ul><p>Reach the church's admin, or add them to the church yourself.</p>`,
    });
    await db.from("join_requests").update({ escalated_at: new Date(now).toISOString() }).in("id", stuckIds);
  } catch (e) {
    console.error("Join request alert:", e);
    return { reminded, escalated: 0 };
  }
  return { reminded, escalated: stuck.length };
}
