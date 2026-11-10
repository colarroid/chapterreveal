import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/brand";
import { memberSermonEmail, memberSermonsEmail } from "./member-email-template";
import { sendEmails } from "./send";

const BATCH = 100;
/** Resend allows about two calls a second. */
const BETWEEN_BATCHES_MS = 600;

/** What lets a link in an email turn that person's emails off, without signing in. */
export function stopToken(userId: string): string {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update(`member-email:${userId}`).digest("hex");
}

export function stopTokenIsRight(userId: string, token: string): boolean {
  const wanted = Buffer.from(stopToken(userId));
  const given = Buffer.from(token);
  return !!process.env.SUPABASE_SERVICE_ROLE_KEY && wanted.length === given.length && timingSafeEqual(wanted, given);
}

/** Sermons approved longer ago than this are old news: they aren't emailed. */
const NEWS_DAYS = 14;

/** The start of today (UTC): a church emails its members once a day. */
export function startOfDay(now: Date = new Date()): string {
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

/**
 * Tells a church's members about an approved sermon. One email a day per
 * church: the first sermon approved in a day goes at once; any approved after
 * it wait, and go together in one email the next morning (the daily job).
 * Returns how many people were emailed, 0 when it was held for tomorrow.
 */
export async function emailMembers(admin: SupabaseClient, summaryId: string): Promise<number> {
  const { data: sermon } = await admin.from("sermon_summaries").select("church_id").eq("id", summaryId).eq("status", "published").is("members_emailed_at", null).maybeSingle();
  return sermon ? emailChurch(admin, sermon.church_id as string) : 0;
}

/**
 * Emails a church's members every approved sermon they haven't been told
 * about, in one email, unless the church has emailed them already today.
 * Taking the sermons first means two calls at the same moment can't both
 * send. If nothing at all goes out they're let go again, for the daily job.
 */
export async function emailChurch(admin: SupabaseClient, churchId: string): Promise<number> {
  const { count } = await admin.from("sermon_summaries").select("id", { count: "exact", head: true }).eq("church_id", churchId).gte("members_emailed_at", startOfDay());
  if (count) return 0;

  const { data: taken, error } = await admin
    .from("sermon_summaries")
    .update({ members_emailed_at: new Date().toISOString() })
    .eq("church_id", churchId)
    .eq("status", "published")
    .is("members_emailed_at", null)
    .gte("published_at", new Date(Date.now() - NEWS_DAYS * 86_400_000).toISOString())
    .select("id, service_id, title, preacher, overview");
  if (error || !taken?.length) return 0;
  const ids = taken.map((t) => t.id as string);
  const letGo = () => admin.from("sermon_summaries").update({ members_emailed_at: null }).in("id", ids);

  const [{ data: church }, { data: services }, { data: people, error: peopleError }] = await Promise.all([
    admin.from("churches").select("name").eq("id", churchId).maybeSingle(),
    admin.from("services").select("id, started_at").in("id", taken.map((t) => t.service_id as string)),
    admin.rpc("sermon_email_recipients", { p_church: churchId }),
  ]);
  const when = new Map((services ?? []).map((v) => [v.id as string, v.started_at as string]));
  if (peopleError || !church || taken.some((t) => !when.has(t.service_id as string))) {
    await letGo();
    return 0;
  }

  const site = SITE_URL.replace(/\/$/, "");
  // Oldest first, as they were preached.
  const sermons = taken
    .map((t) => ({ id: t.id as string, title: t.title as string, preacher: t.preacher as string | null, overview: t.overview as string, preachedAt: when.get(t.service_id as string)!, readUrl: `${site}/companion/${t.id}` }))
    .sort((a, b) => a.preachedAt.localeCompare(b.preachedAt));
  const emails = ((people ?? []) as { user_id: string; email: string; first_name: string }[]).map((p) => {
    const stopUrl = `${site}/api/members/unsubscribe?u=${p.user_id}&t=${stopToken(p.user_id)}`;
    const about = { churchName: church.name as string, firstName: p.first_name, stopUrl };
    return {
      to: p.email,
      stopUrl,
      ...(sermons.length === 1 ? memberSermonEmail({ ...about, ...sermons[0] }) : memberSermonsEmail({ ...about, sermons, allUrl: `${site}/companion` })),
    };
  });

  let sent = 0;
  for (let i = 0; i < emails.length; i += BATCH) {
    if (i) await new Promise((r) => setTimeout(r, BETWEEN_BATCHES_MS));
    const batch = emails.slice(i, i + BATCH);
    try {
      await sendEmails(batch);
      sent += batch.length;
    } catch (e) {
      console.error(`Sermon email to members failed (church ${churchId}, from ${i}):`, e);
    }
  }
  if (!sent && emails.length) await letGo();
  return sent;
}
