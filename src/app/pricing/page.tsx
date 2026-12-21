import { headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME, LEGAL } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { DEFAULT_PRICE, formatPrice, FREE_SERVICE_HOURS, priceFor } from "@/lib/plans";
import { getSessionUser } from "@/lib/supabase/server";
import { onApp } from "@/lib/app-host";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Reveal, Words } from "@/components/landing/reveal";
import { Faq } from "@/components/landing/faq";
import { Haze } from "@/components/landing/haze";
import { PricingPlans } from "./plans";

export const metadata = {
  ...pageMetadata({
    title: "Church presentation software pricing: free to start",
    description: `${APP_NAME}'s church presentation software pricing: every feature on every plan. Start free with ${FREE_SERVICE_HOURS} hours of service time; Pro is unlimited, for ${formatPrice(DEFAULT_PRICE.monthly, "USD")} a month or ${formatPrice(DEFAULT_PRICE.yearly, "USD")} a year.`,
    path: "/pricing",
  }),
  // Search engines go by the title, the description and the words on the page; kept for the ones that still read it.
  keywords: ["church presentation software pricing", "church presentation software", "free church presentation software", "church projection software price", "worship software pricing"],
};

const FAQ: [string, string][] = [
  [
    "What is service time?",
    `The time ${APP_NAME} spends listening to your services, from Start service until the service ends. Searching for verses, showing them by hand, slides and the projector don't count.`,
  ],
  [
    "Is anything missing from Free?",
    `No. Every feature is on both plans: verses as they're preached, lyrics that follow the singing, Hebrew and Greek word study, every Bible translation we offer, slides and imported presentations, videos, and every projector and livestream output. Free includes ${FREE_SERVICE_HOURS} hours of service time; Pro is unlimited.`,
  ],
  [
    `What happens when our ${FREE_SERVICE_HOURS} hours are used?`,
    `A service that's running always carries on to its end. After that, ${APP_NAME} won't start listening again until you upgrade to Pro. Everything you made stays, and you can still show verses, songs and slides by hand.`,
  ],
  [
    "Do we need a card to start?",
    "No. Every church starts on Free, with no card.",
  ],
  [
    "Is there a limit on people or screens?",
    "No. Invite your whole media team, and open the output on as many projectors, TVs and livestream computers as you need, on either plan.",
  ],
  [
    "What do we need to run it?",
    `A computer with a current web browser, such as Chrome or Edge, and a microphone or a feed from your sound desk. There's nothing to install. ${APP_NAME} works alongside vMix and OBS for livestreams.`,
  ],
  [
    "What if the internet drops during service?",
    "Bibles are kept on the computer, so you can still find and show verses. Listening reconnects on its own when the connection returns and catches up on what was said, and nothing in the transcript is lost.",
  ],
  [
    "Do you record our services?",
    `No. ${APP_NAME} turns what it hears into text and keeps only the transcript, never the audio. It listens only after someone starts the service.`,
  ],
  [
    "Why is the price different in my country?",
    "We set prices in local currency for some countries, such as Nigeria and Canada, instead of following exchange rates. Everywhere else pays in US dollars.",
  ],
  [
    "Monthly or annual?",
    "Either. Annual costs less than paying monthly for a year; the saving shows on the plans above.",
  ],
  [
    "Can we go back to Free?",
    `Yes. Everything you made stays, and your service time counts toward Free's ${FREE_SERVICE_HOURS} hours again.`,
  ],
  [
    "Is it for one church or many?",
    `Each church has its own account, members and settings. If you run more than one branch, set each up as its own church, or email ${LEGAL.supportEmail} and we'll help.`,
  ],
];

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ country?: string; billing?: string }> }) {
  // Prices in the visitor's currency: Vercel says which country the request
  // came from. ?country=NG (or CA, US) shows another country's prices.
  const { country, billing } = await searchParams;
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
      <SiteHeader signedIn={signedIn} />
      <main>
        {/* The header, after parloa.com's pricing page: a dark band, full
            width, with light drifting behind (ours green); the large serif
            headline at the bottom left and the line beside it on the right,
            both sitting on the same baseline. */}
        <section className="relative isolate overflow-hidden bg-[#030d07] text-white">
          <Haze />
          <Reveal className="relative mx-auto grid max-w-[80rem] px-5 pt-40 pb-16 sm:px-12 lg:grid-cols-12 lg:items-end lg:gap-x-5 lg:pt-[279px] lg:pb-[86px]">
            <h1 className="type-hero lg:col-span-7">
              <Words text="Every feature, on every plan." />
            </h1>
            <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-0" style={{ "--delay": "0.6s" } as CSSProperties}>
              <p className="type-body text-white/80">
                Church presentation software pricing made simple: start free with everything {APP_NAME} does, and {FREE_SERVICE_HOURS} hours of service time. When your
                church is ready for every Sunday, Pro makes service time unlimited.
              </p>
              <div className="mt-8 flex flex-wrap gap-2.5">
                <Link href={onApp(signedIn ? "/scriptures" : "/signup")} className={`${button} bg-[#1ed760] text-black hover:brightness-105`}>
                  {signedIn ? "Open console" : "Set up your church"}
                </Link>
                <Link href="/features" className={`${button} bg-white/10 text-white ring-1 ring-white/15 backdrop-blur hover:bg-white/18`}>
                  See features
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
        <Reveal className="mx-auto max-w-[80rem] px-5 pt-16 pb-28 sm:px-12 sm:pt-20 sm:pb-32">
          {/* The plans at their width before the redesign, lined up with the headline. */}
          <div className="reveal-fade max-w-[56rem]" style={{ "--delay": "0.3s" } as CSSProperties}>
            <PricingPlans price={price} startYearly={billing === "yearly"} />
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
