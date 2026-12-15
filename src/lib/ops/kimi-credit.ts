import "server-only";
import { createClient } from "@supabase/supabase-js";
import { LEGAL } from "@/lib/brand";
import { sendEmail } from "@/lib/summary/send";

// Kimi's credit, for the owner. On 2026-12-15 the account ran out mid-afternoon
// ("suspended due to insufficient balance") and nothing said so: every
// church's sermon points, titles, summaries and song search would have
// stopped checking until someone noticed. Now the first call that finds it
// out of credit emails the owner (at most every few hours), and the
// twice-weekly service report says what's left.

const STATE = "kimi-credit";
/** At most one email about it this often. */
const EMAIL_EVERY_MS = 6 * 60 * 60_000;
/** Below this (US dollars), the service report says to top up. */
export const LOW_CREDIT = 5;

/** What's left on Kimi's account (US dollars), or null when it can't be read. */
export async function kimiBalance(): Promise<number | null> {
  const key = process.env.MOONSHOT_API_KEY?.trim();
  if (!key) return null;
  try {
    const res = await fetch("https://api.moonshot.ai/v1/users/me/balance", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    const data = (await res.json()) as { data?: { available_balance?: unknown } };
    const n = data.data?.available_balance;
    return typeof n === "number" ? n : null;
  } catch {
    return null;
  }
}

/** Kimi said it's out of credit: tell the owner, once in a while. Never throws. */
export async function noteOutOfCredit(): Promise<void> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey || !process.env.RESEND_API_KEY) return;
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: saved } = await db.from("ops_state").select("value").eq("key", STATE).maybeSingle();
    const state = (saved?.value ?? {}) as { emailedAt?: number };
    const now = Date.now();
    if (state.emailedAt && now - state.emailedAt < EMAIL_EVERY_MS) return;
    await db.from("ops_state").upsert({ key: STATE, value: { ...state, emailedAt: now, outAt: now }, updated_at: new Date(now).toISOString() });
    const to = (process.env.LOGIN_ALERT_TO ?? LEGAL.contactEmail).split(",").map((s) => s.trim()).filter(Boolean);
    const subject = "ReedArk's AI is out of credit";
    const text =
      "Kimi (the AI that checks sermon points and titles, writes sermon summaries and searches songs) says the account is out of credit, so every call fails.\n\n" +
      "Until it's topped up, sermon points and titles wait on cards for the operators instead of going up by themselves, and summaries and song search stop.\n\n" +
      "Top up at platform.moonshot.ai (Billing). This email comes at most every 6 hours while it lasts.";
    await sendEmail(to, { subject, text, html: text.split("\n\n").map((p) => `<p>${p}</p>`).join("") });
  } catch (e) {
    console.error("Couldn't tell the owner Kimi is out of credit:", e);
  }
}
