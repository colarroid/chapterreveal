// What each plan includes. Since 2026-10-26 both plans have every feature;
// Free has 8 hours of service time in all, Pro ("paid" in the database)
// unlimited. The database enforces the same (supabase/migrations 0050:
// plan_limit and service_time); keep them in step.

export type Plan = "free" | "paid";

/** Free's service time, in seconds of listening (services.audio_seconds), in all. */
export const FREE_SERVICE_SECONDS = 8 * 3600;
export const FREE_SERVICE_HOURS = FREE_SERVICE_SECONDS / 3600;

export interface Limits {
  image: number;
  video: number;
  gradient: number;
  /** Picture and video slides kept at a time. */
  slide: number;
  /** Pictures on one picture slide, shown side by side. */
  slideImages: number;
  /** Video slides allowed at all. */
  videoSlides: boolean;
  /** Presentations a church can have. */
  decks: number;
  /** Slides in one presentation. */
  deckSlides: number;
  /** Pictures in one presentation, counting every picture on its slides. */
  deckImages: number;
}

const UNLIMITED: Limits = { image: Infinity, video: Infinity, gradient: Infinity, slide: Infinity, slideImages: 6, videoSlides: true, decks: Infinity, deckSlides: Infinity, deckImages: Infinity };
export const PLAN_LIMITS: Record<Plan, Limits> = { free: UNLIMITED, paid: UNLIMITED };

export const planName = (plan: Plan) => (plan === "paid" ? "Pro" : "Free");

/** The church's service time, as public.service_time() returns it (migration 0050). */
export interface ServiceTime {
  plan: string;
  /** Seconds; null on Pro. */
  limit: number | null;
  used: number;
  /** Used before the service open now (all of it when none is). */
  used_before_open: number;
}

/**
 * Whether Free's hours are used up, counting `used` (everything) or
 * `used_before_open` (before the service running now). Not known (an
 * error, or before migration 0050): no limit.
 */
export function serviceTimeUp(time: unknown, count: "used" | "used_before_open" = "used"): boolean {
  const t = time as Partial<ServiceTime> | null;
  return !!t && typeof t.limit === "number" && typeof t[count] === "number" && t[count]! >= t.limit;
}

/** "7 h 45 min", "40 min", "8 h": service time as people say it. */
export function formatServiceTime(seconds: number): string {
  const m = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(m / 60);
  if (!h) return `${m} min`;
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Whether a Pro plan's end (church_plans.paid_until, migration 0045) has passed; no end never has. */
export const planEnded = (until: string | null | undefined): boolean => !!until && new Date(until).getTime() <= Date.now();

/** "5 pictures", "2 videos", "10 gradients". */
export function limitText(kind: "image" | "video" | "gradient" | "slide", n: number): string {
  if (kind === "slide") return `${n} picture and video slide${n === 1 ? "" : "s"}`;
  const word = kind === "image" ? "picture" : kind;
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The Pro plan's price in one currency. */
export interface Price {
  currency: "USD" | "NGN" | "CAD";
  monthly: number;
  yearly: number;
}

/** US dollars: the United States and everywhere without its own price. */
export const DEFAULT_PRICE: Price = { currency: "USD", monthly: 10, yearly: 80 };

/** Set prices in local currency, by country code (not live exchange rates). */
const LOCAL_PRICES: Record<string, Price> = {
  NG: { currency: "NGN", monthly: 13_000, yearly: 104_000 },
  CA: { currency: "CAD", monthly: 14, yearly: 110 },
};

/** The Pro price for a visitor's country (from the request; US dollars when unknown). */
export const priceFor = (country?: string | null): Price => LOCAL_PRICES[(country ?? "").toUpperCase()] ?? DEFAULT_PRICE;

/** "$10", "₦13,000", "CA$14", "$6.67". */
export function formatPrice(amount: number, currency: Price["currency"]): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    // "₦13,000" (the default writes "NGN 13,000"); Canadian dollars keep "CA$" so they're not read as US dollars.
    currencyDisplay: currency === "NGN" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: amount % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
