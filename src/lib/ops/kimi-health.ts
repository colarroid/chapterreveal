import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { LEGAL } from "@/lib/brand";
import { sendEmail } from "@/lib/summary/send";
import { kimiModel } from "./kimi-model";

// Kimi not working, told to the owner. On 2026-12-15 the account ran out of
// credit, and on 2026-12-31 the model we used was withdrawn in the middle of
// crossover services: both times every church's sermon points, titles,
// summaries and song search stopped checking, and nothing said so.
//
// Two ways it's noticed: a call that fails (noteKimiFailure, from every place
// that asks Kimi), and an hourly look at its list of models (checkKimi, from
// api/cron/login-alert), which costs nothing and finds a withdrawn model
// before a service does. One email per kind of trouble, at most every few hours.

const KIMI = "https://api.moonshot.ai/v1";
const STATE = "kimi-health";
const EMAIL_EVERY_MS = 6 * 60 * 60_000;
/** "Not answering" is believed after this many failures in this long, and a test question that fails too. */
const FAILURES = 3;
const FAILURES_WITHIN_MS = 10 * 60_000;
const TEST_LIMIT_MS = 15_000;

/** credit: none left. model: ours was withdrawn. key: refused. silent: errors or no answer. */
export type KimiTrouble = "credit" | "model" | "key" | "silent";

interface State {
  /** When each kind was last emailed. */
  emailed?: Partial<Record<KimiTrouble, number>>;
  /** Recent failures that may only be a slow moment. */
  failures?: number[];
  /** The last hourly look, and what it found ("ok"). */
  checkedAt?: number;
  found?: string;
}

const OUT_OF_CREDIT_REPLY = /insufficient balance|exceeded_current_quota|suspended|recharge/i;

/** What a failed call says is wrong, or null when it's nothing to report (too many at once, or words it won't read). `status` null: no answer at all. */
export function kimiTrouble(status: number | null, body = ""): KimiTrouble | null {
  if (OUT_OF_CREDIT_REPLY.test(body)) return "credit";
  if (status === 404 && /model/i.test(body)) return "model";
  if (status === 401 || status === 403) return "key";
  if (status === 429 || /content_filter|high risk/i.test(body)) return null;
  return "silent";
}

const headers = (key: string) => ({ Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
const modelsInUse = () => [...new Set([kimiModel(process.env.KIMI_SUMMARY_MODEL), kimiModel(process.env.KIMI_SEARCH_MODEL)])];

/** Kimi's models now (free to ask). */
async function modelsOffered(key: string): Promise<{ trouble: KimiTrouble | null; names: string[] }> {
  try {
    const res = await fetch(`${KIMI}/models`, { headers: headers(key), signal: AbortSignal.timeout(TEST_LIMIT_MS) });
    if (!res.ok) return { trouble: kimiTrouble(res.status, (await res.text()).slice(0, 300)), names: [] };
    const names = (((await res.json()) as { data?: { id?: string }[] }).data ?? []).flatMap((m) => (m.id ? [m.id] : []));
    return { trouble: null, names };
  } catch {
    return { trouble: "silent", names: [] };
  }
}

/** A question of a few words, asked as the live checks ask: what's wrong, or null when it answers. */
async function testQuestion(key: string): Promise<KimiTrouble | null> {
  try {
    const res = await fetch(`${KIMI}/chat/completions`, {
      method: "POST",
      headers: headers(key),
      body: JSON.stringify({ model: modelsInUse()[0], max_tokens: 20, response_format: { type: "json_object" }, thinking: { type: "disabled" }, messages: [{ role: "user", content: 'Reply with this JSON: {"ok": true}' }] }),
      signal: AbortSignal.timeout(TEST_LIMIT_MS),
    });
    return res.ok ? null : kimiTrouble(res.status, (await res.text()).slice(0, 300));
  } catch {
    return "silent";
  }
}

const EFFECT =
  "Until it's fixed, for every church: sermon points and titles wait on cards for the operators instead of going up by themselves, sermon summaries wait, and finding lyrics online is less reliable. Verses called by reference, songs already in the library and slides still work.";

function words(trouble: KimiTrouble, offered: string[]): { subject: string; text: string } {
  const [subject, what, todo] = {
    credit: ["ReedArk's AI is out of credit", "Kimi, the AI ReedArk uses, says the account is out of credit, so every call fails.", "Top up at platform.moonshot.ai (Billing)."],
    model: [
      "ReedArk's AI model was withdrawn",
      `Kimi, the AI ReedArk uses, no longer offers the model ReedArk asks for (${modelsInUse().join(", ")}), so its calls fail.`,
      `ReedArk needs switching to a newer model.${offered.length ? ` Kimi now offers: ${offered.join(", ")}.` : ""} It can be switched without new code: set KIMI_SUMMARY_MODEL and KIMI_SEARCH_MODEL in Vercel to the new name, then redeploy.`,
    ],
    key: ["ReedArk's AI key is being refused", "Kimi, the AI ReedArk uses, is refusing ReedArk's key, so every call fails.", "Check the key at platform.moonshot.ai (API keys) and MOONSHOT_API_KEY in Vercel, then redeploy."],
    silent: ["ReedArk's AI isn't answering", `Kimi, the AI ReedArk uses, failed ${FAILURES} times or more in ten minutes, and a test question just now failed too.`, "If it's an outage at Kimi, it comes back by itself: ReedArk tries again with every call."],
  }[trouble];
  return { subject, text: `${what}\n\n${EFFECT}\n\n${todo}\n\nThis email comes at most every 6 hours while it lasts.` };
}

function database(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

/**
 * Changes what's saved, unless another call changed it first (several fail
 * in the same second during a service): then false, and that one sees to it.
 */
async function change(db: SupabaseClient, edit: (state: State, now: number) => State | null): Promise<boolean> {
  const { data: saved } = await db.from("ops_state").select("value, updated_at").eq("key", STATE).maybeSingle();
  const now = Date.now();
  const value = edit((saved?.value ?? {}) as State, now);
  if (!value) return false;
  const row = { value, updated_at: new Date(now).toISOString() };
  const { data, error } = saved ? await db.from("ops_state").update(row).eq("key", STATE).eq("updated_at", saved.updated_at).select("key") : await db.from("ops_state").insert({ key: STATE, ...row }).select("key");
  return !error && !!data?.length;
}

/** Emails the owner, unless that was done in the last few hours. */
async function tell(db: SupabaseClient, trouble: KimiTrouble, offered: string[] = []) {
  if (!process.env.RESEND_API_KEY) return;
  const mine = await change(db, (state, now) => (now - (state.emailed?.[trouble] ?? 0) < EMAIL_EVERY_MS ? null : { ...state, failures: [], emailed: { ...state.emailed, [trouble]: now } }));
  if (!mine) return;
  const to = (process.env.LOGIN_ALERT_TO ?? LEGAL.contactEmail).split(",").map((s) => s.trim()).filter(Boolean);
  const { subject, text } = words(trouble, offered);
  try {
    await sendEmail(to, { subject, text, html: text.split("\n\n").map((p) => `<p>${p}</p>`).join("") });
  } catch (e) {
    // Not sent: the next failure tries again.
    await change(db, (state) => ({ ...state, emailed: { ...state.emailed, [trouble]: 0 } }));
    throw e;
  }
}

/** What noteKimiFailure does, awaited. */
export async function handleKimiFailure(trouble: KimiTrouble): Promise<void> {
  const key = process.env.MOONSHOT_API_KEY?.trim();
  const db = database();
  if (!key || !db) return;
  if (trouble !== "silent") return tell(db, trouble, trouble === "model" ? (await modelsOffered(key)).names : []);
  let enough = false;
  const mine = await change(db, (state, now) => {
    if (now - (state.emailed?.silent ?? 0) < EMAIL_EVERY_MS) return null;
    const failures = [...(state.failures ?? []).filter((at) => now - at < FAILURES_WITHIN_MS), now];
    enough = failures.length >= FAILURES;
    // Counted afresh after a test question, so a slow evening asks few of them.
    return { ...state, failures: enough ? [] : failures };
  });
  if (!mine || !enough) return;
  const found = await testQuestion(key);
  if (found) await tell(db, found, found === "model" ? (await modelsOffered(key)).names : []);
}

/** A call to Kimi failed: tells the owner if it's more than a slow moment. Never throws, never waited for. */
export function noteKimiFailure(status: number | null, body = ""): void {
  const trouble = kimiTrouble(status, body);
  if (!trouble) return;
  const work = () => handleKimiFailure(trouble).catch((e) => console.error("Couldn't tell the owner about Kimi:", e));
  try {
    // Once the answer has gone back, so nobody waits for it.
    after(work);
  } catch {
    void work();
  }
}

/** The hourly look: our models still offered, the key taken. Free. Never throws. */
export async function checkKimi(): Promise<void> {
  try {
    const key = process.env.MOONSHOT_API_KEY?.trim();
    const db = database();
    if (!key || !db) return;
    const { trouble, names } = await modelsOffered(key);
    const gone = !trouble && names.length > 0 && modelsInUse().some((m) => !names.includes(m));
    const found = trouble ?? (gone ? "model" : null);
    await change(db, (state, now) => ({ ...state, checkedAt: now, found: found ?? "ok" }));
    if (found === "silent") await handleKimiFailure("silent");
    else if (found) await tell(db, found, names);
  } catch (e) {
    console.error("Kimi check:", e);
  }
}
