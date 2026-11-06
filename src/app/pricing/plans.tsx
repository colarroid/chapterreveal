"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatPrice, FREE_SERVICE_HOURS, type Price } from "@/lib/plans";

// Both plans have every feature; they differ only in service time.
const FEATURES = [
  "Verses on screen in less than a second, as they're preached",
  "Worship lyrics that follow the singing",
  "Hebrew and Greek word study on screen",
  "Every Bible translation we offer",
  "Shared song library, your own songs and playlists",
  "Slides, videos and imported PowerPoint, Google Slides and PDF",
  "Projector, lower third and green-screen livestream outputs",
  "Service history, and Bibles that work offline",
];
const PRO_EXTRAS = ["Unlimited service time, every Sunday and midweek", "New features as soon as they're released"];

/**
 * The plans with a Monthly / Annual switch. `upgrade`: Pro on its own, for
 * a church whose Free time is used (the app's upgrade sheet), its button
 * asking us to switch it on (no online payment yet: plans are set on the
 * admin site). `startYearly`: opens on Annual, from the offer bar.
 */
export function PricingPlans({ price, upgrade = false, startYearly = false }: { price: Price; upgrade?: boolean; startYearly?: boolean }) {
  const [yearly, setYearly] = useState(startYearly);
  const money = (n: number) => formatPrice(n, price.currency);
  const saving = Math.round((1 - price.yearly / (price.monthly * 12)) * 100);
  // A month of the yearly price, rounded to what reads naturally.
  const perMonth = price.yearly / 12;
  const perMonthText = money(price.currency === "NGN" ? Math.round(perMonth) : Math.round(perMonth * 100) / 100);

  // In the site's type (after parloa.com): plan names as small mono labels,
  // prices in the serif, Geist light for the words, square buttons.
  const cta = "type-button mt-8 flex h-11 items-center justify-center rounded-md transition-[opacity,filter] duration-[var(--speed-md)]";
  return (
    <div>
      {/* Monthly / Annual. */}
      <div className="flex">
        <div role="radiogroup" aria-label="Billing" className="inline-flex items-center rounded-md bg-surface p-1">
          {([
            [false, "Monthly"],
            [true, "Annual"],
          ] as const).map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={yearly === value}
              onClick={() => setYearly(value)}
              className={`type-button flex h-9 items-center gap-2 rounded-[4px] px-4 transition-colors duration-[var(--speed-md)] ${
                yearly === value ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"
              }`}
            >
              {label}
              {value && <span className="rounded-sm bg-accent-fill px-1.5 py-1 type-micro text-on-accent">Save {saving}%</span>}
            </button>
          ))}
        </div>
      </div>

      <div className={`mt-8 grid gap-5 ${upgrade ? "" : "md:grid-cols-2"}`}>
        {/* Free */}
        {!upgrade && (
          <div className="rounded-[10px] bg-surface p-7 sm:p-10">
            <div className="flex h-full flex-col">
              <h2 className="type-eyebrow text-muted">Free</h2>
              <p className="mt-6 type-body text-muted">Every feature, to try on real services.</p>
              <p className="mt-8 flex items-baseline gap-2">
                <span className="type-display tabular-nums">{money(0)}</span>
                <span className="type-small text-muted">forever</span>
              </p>
              <p className="mt-4 type-small text-muted">{FREE_SERVICE_HOURS} hours of service time. No card needed.</p>
              <Link href="/signup" className={`${cta} bg-ink text-bg hover:opacity-90`}>
                Start free
              </Link>
              <Features title="Includes" items={[`${FREE_SERVICE_HOURS} hours of service time`, ...FEATURES]} />
            </div>
          </div>
        )}

        {/* Pro */}
        <div className="rounded-[10px] bg-surface p-7 ring-2 ring-accent-fill sm:p-10">
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2">
              <h2 className="type-eyebrow text-muted">Pro</h2>
              <span className="-my-1 rounded-sm bg-accent-fill px-1.5 py-1 type-micro text-on-accent uppercase">Unlimited</span>
            </div>
            <p className="mt-6 type-body text-muted">For every service, all year round.</p>
            <p className="mt-8 flex items-baseline gap-2">
              <span className="type-display tabular-nums">{money(yearly ? price.yearly : price.monthly)}</span>
              <span className="type-small text-muted">{yearly ? "per year" : "per month"}</span>
            </p>
            <p className="mt-4 type-small text-muted">
              {yearly
                ? `${perMonthText} a month, billed yearly. You save ${money(price.monthly * 12 - price.yearly)}.`
                : `Or ${money(price.yearly)} a year: save ${saving}%.`}
            </p>
            {upgrade ? (
              // A new tab, so the app stays where it was.
              <a href="/contact" target="_blank" rel="noopener" className={`${cta} bg-accent-fill text-on-accent hover:brightness-105`}>
                Upgrade to Pro
              </a>
            ) : (
              <Link href="/signup" className={`${cta} bg-accent-fill text-on-accent hover:brightness-105`}>
                Start free, upgrade anytime
              </Link>
            )}
            {upgrade && <p className="mt-3 type-caption text-muted">Send us a message and we&apos;ll switch your church to Pro.</p>}
            {upgrade ? <Features title="Includes" items={[...PRO_EXTRAS, ...FEATURES]} /> : <Features title="Everything in Free, plus" items={PRO_EXTRAS} />}
          </div>
        </div>
      </div>
      <p className="mt-6 type-small text-muted">
        {upgrade ? "" : "Every church starts on Free. "}Prices in {price.currency === "NGN" ? "Nigerian naira" : price.currency === "CAD" ? "Canadian dollars" : "US dollars"}.
      </p>
    </div>
  );
}

function Features({ title, items, muted = false }: { title: string; items: string[]; muted?: boolean }) {
  return (
    <div className="mt-10 border-t border-line pt-8">
      <p className="type-eyebrow text-muted">{title}</p>
      <ul className="mt-6 space-y-3">
        {items.map((f) => (
          <li key={f} className={`flex gap-2.5 text-base leading-snug font-light ${muted ? "text-muted" : ""}`}>
            <Check size={17} className="mt-0.5 shrink-0 text-accent" />
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
