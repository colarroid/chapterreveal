import { headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { DEFAULT_PRICE, formatPrice, priceFor } from "@/lib/plans";
import { getSessionUser } from "@/lib/supabase/server";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Reveal, Words } from "@/components/landing/reveal";
import { Faq } from "@/components/landing/faq";
import { PricingPlans } from "./plans";

export const metadata = pageMetadata({
  title: "Pricing: free church presentation software",
  description: `Start free with automatic scripture and lyrics projection. Paid is ${formatPrice(DEFAULT_PRICE.monthly, "USD")} a month or ${formatPrice(DEFAULT_PRICE.yearly, "USD")} a year, for video slides, PowerPoint imports and unlimited presentations.`,
  path: "/pricing",
});

const FAQ: [string, string][] = [
  [
    "Do we need a card to start?",
    `No. Every church starts on Free, with no card. Sign up, name your church and ${APP_NAME} is ready for Sunday.`,
  ],
  [
    "What's the same on both plans?",
    "Everything that puts words on screen: hearing the preacher and the singing, every Bible translation we offer, the song library, playlists, text and picture slides, the projector and livestream outputs, history and offline Bibles.",
  ],
  [
    "What changes on Paid?",
    "You get video slides, importing PowerPoint, Google Slides and PDF presentations, unlimited presentations, and instant access to new features and updates as soon as they're released.",
  ],
  [
    "Can we switch back to Free?",
    "Yes. Everything you made stays; you just can't add beyond the Free allowance until you upgrade again.",
  ],
];

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ country?: string }> }) {
  // Prices in the visitor's currency: Vercel says which country the request
  // came from. ?country=NG (or CA, US) shows another country's prices.
  const { country } = await searchParams;
  const price = priceFor(country ?? (await headers()).get("x-vercel-ip-country"));
  const signedIn = !!(await getSessionUser());
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Pricing", path: "/pricing" })} />
      {/* The questions below, for search results. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        }}
      />
      <SiteHeader signedIn={signedIn} light />
      <main>
        {/* The page's hero, as on the Features page (after parloa.com's "big
            hero"): a label and a large serif headline on the left, the line
            and two buttons on the right; then the plans. */}
        <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
          <div className="lg:col-span-7">
            <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
              Pricing
            </p>
            <h1 className="type-hero">
              <Words text="Simple pricing for every church." />
            </h1>
          </div>
          <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px]" style={{ "--delay": "0.6s" } as CSSProperties}>
            <p className="type-body">
              Start free, with everything that puts scripture and lyrics on screen. Upgrade when your church needs more room. No card needed, and every
              church begins on Free.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link href={signedIn ? "/dashboard" : "/signup"} className={`${button} bg-ink text-bg hover:opacity-90`}>
                {signedIn ? "Open console" : "Set up your church"}
              </Link>
              <Link href="/features" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
                See features
              </Link>
            </div>
          </div>
        </Reveal>
        <Reveal className="mx-auto max-w-[80rem] px-5 pb-28 sm:px-12 sm:pb-32">
          <div className="reveal-fade" style={{ "--delay": "0.3s" } as CSSProperties}>
            <PricingPlans price={price} />
          </div>
        </Reveal>

        <Faq title="Questions churches ask us." items={FAQ} />
      </main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
