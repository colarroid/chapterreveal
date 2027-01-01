import "server-only";

// What's left on Kimi's account, for the twice-weekly service report. Running
// out, and every other way Kimi can stop, emails the owner (kimi-health.ts).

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
