import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/brand";
import { memberSermonEmail } from "./member-email-template";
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

/**
 * Tells a church's members about an approved sermon, once. Taking the sermon
 * first means two calls at the same moment can't both send. If nothing at all
 * goes out it's let go again, for the daily job to retry.
 */
export async function emailMembers(admin: SupabaseClient, summaryId: string): Promise<number> {
  const { data: sermon, error } = await admin
    .from("sermon_summaries")
    .update({ members_emailed_at: new Date().toISOString() })
    .eq("id", summaryId)
    .eq("status", "published")
    .is("members_emailed_at", null)
    .select("id, church_id, service_id, title, preacher, overview")
    .maybeSingle();
  if (error || !sermon) return 0;

  const [{ data: church }, { data: service }, { data: people, error: peopleError }] = await Promise.all([
    admin.from("churches").select("name").eq("id", sermon.church_id).maybeSingle(),
    admin.from("services").select("started_at").eq("id", sermon.service_id).maybeSingle(),
    admin.rpc("sermon_email_recipients", { p_church: sermon.church_id }),
  ]);
  const letGo = () => admin.from("sermon_summaries").update({ members_emailed_at: null }).eq("id", summaryId);
  if (peopleError || !church || !service) {
    await letGo();
    return 0;
  }

  const site = SITE_URL.replace(/\/$/, "");
  const emails = ((people ?? []) as { user_id: string; email: string; first_name: string }[]).map((p) => {
    const stopUrl = `${site}/api/members/unsubscribe?u=${p.user_id}&t=${stopToken(p.user_id)}`;
    return {
      to: p.email,
      stopUrl,
      ...memberSermonEmail({
        churchName: church.name as string,
        firstName: p.first_name,
        title: sermon.title as string,
        preacher: sermon.preacher as string | null,
        overview: sermon.overview as string,
        preachedAt: service.started_at as string,
        readUrl: `${site}/companion/${sermon.id}`,
        stopUrl,
      }),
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
      console.error(`Sermon email to members failed (${summaryId}, from ${i}):`, e);
    }
  }
  if (!sent && emails.length) await letGo();
  return sent;
}
