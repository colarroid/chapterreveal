import { withDialCode } from "./geo";

// Three months of Pro, free, for churches on the Free plan (migration 0132).

/** Where a church stands with the offer, as public.pro_offer() returns it; null when it isn't for them. */
export type ProOfferState = { state: "open"; phone: string | null } | { state: "claimed" } | null;

/** "Not now" puts it away for this long. */
export const OFFER_AGAIN_MS = 7 * 24 * 60 * 60_000;

/** Whether it was put away too recently to show again (`stored`: when, in ms). */
export function offerPutAway(stored: string | null, now: number): boolean {
  const at = Number(stored);
  return at > 0 && now - at < OFFER_AGAIN_MS;
}

export interface OfferClaim {
  firstName: string;
  lastName: string;
  phone: string;
  churchName: string;
  country: string;
  region: string;
  street: string;
}

/** The form as sent: text only, trimmed, the phone with its country's code so WhatsApp finds it. */
export function readClaim(body: unknown): OfferClaim {
  const b = (body ?? {}) as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof b[key] === "string" ? (b[key] as string).trim().slice(0, max) : "");
  const country = text("country", 2).toUpperCase();
  return {
    firstName: text("firstName", 80),
    lastName: text("lastName", 80),
    phone: withDialCode(text("phone", 20), country).slice(0, 20),
    churchName: text("churchName", 120),
    country,
    region: text("region", 80),
    street: text("street", 200),
  };
}

/** Opens a WhatsApp chat with whoever claimed, a greeting ready to send. */
export function claimChat(c: OfferClaim): string {
  const hello = `Hello ${c.firstName}, this is ReedArk. Thank you for claiming 3 months of Pro for ${c.churchName}. `;
  return `https://wa.me/${c.phone.replace(/\D/g, "")}?text=${encodeURIComponent(hello)}`;
}
