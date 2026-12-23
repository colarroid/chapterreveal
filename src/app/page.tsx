import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { demoFont } from "@/components/landing/demo-font";
import { HeroTabs } from "@/components/landing/hero-tabs";
import { HoverLink } from "@/components/landing/hover-link";
import { Intro } from "@/components/landing/intro";
import { Reveal, Words } from "@/components/landing/reveal";
import { PointScreens } from "@/components/landing/live-screens";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { TrustSlider } from "@/components/landing/trust";
import { TrustedBy } from "@/components/landing/trusted-by";
import { onApp } from "@/lib/app-host";
import { APP_NAME, LEGAL, SITE_DESCRIPTION, SITE_TITLE, SITE_URL, SOCIAL } from "@/lib/brand";
import { DEFAULT_PRICE, FREE_SERVICE_HOURS } from "@/lib/plans";
import { JsonLd } from "@/lib/seo";

// The home page: a hero that shows the three things ReedArk puts on screen
// (components/landing/hero-tabs.tsx), then a few sections that each say one
// thing, and a dark close with numbers. What each part of the job does is on
// the Features page. Motion is the reveal system in globals.css and
// components/landing/reveal.

// Getting started, under the hero ("How it works" in the menu).
const STEPS = [
  { href: onApp("/signup"), title: "Create your church's account", body: "Free, with no card. Pick the Bible translations your church reads." },
  { href: "/faq#getting-started", title: "Connect the sound desk", body: "A feed from the desk, or a microphone, into the media computer's browser." },
  { href: "/features#screens", title: "Start the service", body: "Open the output on the projector and press Start. Verses and lyrics follow." },
];

// Beside the steps, after parloa.com's live counter: one large figure, then
// the rest along a hairline. These totals until the live ones (public_stats,
// migration 0063) pass them; then the live ones.
const FLOOR = { verses: 15_038, churches: 20 };

/**
 * Verses put on screen automatically and churches that have run a service,
 * across ReedArk, asked of the database at most once an hour. Without an
 * answer (the migration not run yet, or offline), the totals above.
 */
async function liveStats(): Promise<{ verses: number; churches: number }> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return { verses: 0, churches: 0 };
    const res = await fetch(`${url}/rest/v1/rpc/public_stats`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: "{}",
      next: { revalidate: 3600 },
    });
    if (!res.ok) return { verses: 0, churches: 0 };
    const data = (await res.json()) as { verses_auto?: number; churches?: number };
    return { verses: Number(data.verses_auto) || 0, churches: Number(data.churches) || 0 };
  } catch {
    return { verses: 0, churches: 0 };
  }
}

export const metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

// What search engines read about the product (schema.org), alongside the page.
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: APP_NAME,
      // Tells it apart from other brands with a similar name.
      alternateName: `${APP_NAME} church presentation software`,
      url: SITE_URL,
      logo: `${SITE_URL}/brand/app-icon-512.png`,
      description: SITE_DESCRIPTION,
      parentOrganization: { "@type": "Organization", name: LEGAL.operator },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: LEGAL.supportEmail },
      // Its official profiles (SOCIAL in lib/brand.ts).
      sameAs: SOCIAL.map((s) => s.url),
    },
    {
      // A web app (a kind of SoftwareApplication): it runs in the browser.
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#software`,
      name: APP_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      image: `${SITE_URL}/opengraph-image.png`,
      applicationCategory: "MultimediaApplication",
      applicationSubCategory: "Church presentation software",
      operatingSystem: "Web browser",
      browserRequirements: "A current web browser, such as Chrome or Edge",
      featureList: [
        "Bible verses detected as they're preached and put on screen automatically",
        "Bible translation switched when the preacher asks",
        "Hebrew and Greek word study on screen",
        "Worship lyrics that follow the singing, line by line",
        "PowerPoint, Google Slides and PDF import",
        "Text, picture, video and countdown slides",
        "Projector, vMix and OBS outputs, full screen or lower third",
        "Service history with full transcripts",
        "Sermon summaries for church members, approved by the pastor",
        "Keeps working when the internet drops",
      ],
      // The plans as the pricing page shows them in US dollars (the price
      // search engines see; some countries are shown their own currency).
      offers: [
        { "@type": "Offer", name: "Free", description: `Every feature, with ${FREE_SERVICE_HOURS} hours of service time`, price: 0, priceCurrency: "USD", url: `${SITE_URL}/pricing` },
        {
          "@type": "Offer",
          name: "Pro, monthly",
          description: "Every feature, unlimited service time",
          price: DEFAULT_PRICE.monthly,
          priceCurrency: "USD",
          url: `${SITE_URL}/pricing`,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: DEFAULT_PRICE.monthly,
            priceCurrency: "USD",
            referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
          },
        },
        {
          "@type": "Offer",
          name: "Pro, annual",
          description: "Every feature, unlimited service time",
          price: DEFAULT_PRICE.yearly,
          priceCurrency: "USD",
          url: `${SITE_URL}/pricing`,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: DEFAULT_PRICE.yearly,
            priceCurrency: "USD",
            referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "ANN" },
          },
        },
      ],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: APP_NAME,
      inLanguage: "en",
      alternateName: `${APP_NAME} church presentation software`,
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default async function Home() {
  const live = await liveStats();
  const verses = Math.max(live.verses, FLOOR.verses);
  const HEADLINE_FIGURE = { value: verses.toLocaleString("en-US"), label: "verses shown automatically" };
  // "20+" while the total is ours; the live count once it passes it.
  const churches = live.churches > FLOOR.churches ? String(live.churches) : `${FLOOR.churches}+`;
  /** Each label on two lines, as on parloa.com. */
  const START_FIGURES = [{ value: churches, label: ["Active churches", "across Nigeria"] }];

  return (
    <div className={`${demoFont} min-h-dvh bg-surface`}>
      {/* Fixed text from this file only (no user input), so it can go in as is. */}
      <JsonLd data={STRUCTURED_DATA} />
      <Intro />
      <SiteHeader home light />

      <main>

      {/* Hero */}
      <section className="bg-bg px-2 pt-[68px] sm:px-6">
        <div className="relative isolate px-3.5 pt-14 pb-10 text-white sm:px-10 sm:pt-20 sm:pb-20 lg:pt-[104px] lg:pb-[104px]">
          <div aria-hidden className="smooth-cut absolute inset-0 -z-10 [--cut:28px] sm:[--cut:42px]" style={{ background: "var(--hero-panel)" }} />
          <Reveal className="is-in mx-auto flex max-w-[62rem] flex-col items-center text-center">
            <h1 className="font-serif text-[clamp(2.35rem,1.2rem+4.3vw,4.1rem)] leading-[1.07] font-[440] tracking-[-0.015em] text-balance">
              <Words text="The smartest AI-powered projection tool for church media teams" />
            </h1>
            <p className="reveal-fade mt-6 max-w-[34rem] text-[17px] leading-[1.45] text-white/90 text-balance sm:text-[18px]" style={{ "--delay": "0.05s", "--from": 0.4 } as CSSProperties}>
              It listens to the sermon and the singing, and puts the verse or the lyric on screen by itself.
            </p>
            <div className="reveal-fade mt-8 flex flex-wrap justify-center gap-2 sm:gap-4" style={{ "--delay": "0.12s" } as CSSProperties}>
              <StartLink className="inline-flex relative isolate h-[50px] items-center rounded-[calc(13px*var(--smooth))] px-4 sm:px-6 [--cut:13px] before:smooth-cut before:absolute before:inset-0 before:-z-10 before:bg-white text-[16px] font-medium text-[#06200f] transition-transform duration-[var(--speed-md)] ease-[var(--ease-soft)] hover:scale-[1.03]" />
              <HoverLink href="/contact?for=demo" className="inline-flex relative isolate h-[50px] items-center rounded-[calc(13px*var(--smooth))] px-4 sm:px-6 text-[16px] font-medium text-white [--cut:13px] [--edge:rgb(255_255_255/0.38)] [--ring:1px] before:smooth-cut before:absolute before:inset-0 before:-z-10 before:bg-white/15 before:transition-colors before:duration-[var(--speed-md)] after:smooth-ring after:pointer-events-none after:absolute after:inset-0 hover:before:bg-white/25">
                Book a demo
              </HoverLink>
            </div>
            <p className="mt-4 text-[13px] text-white/90">Free to start. No credit card required.</p>
          </Reveal>
          <div className="mt-10 sm:mt-12">
            <HeroTabs />
          </div>
        </div>
      </section>

      <TrustedBy />

      <Reveal as="section" id="how-it-works" className="scroll-mt-16 bg-bg pt-10 pb-20 sm:pt-14 sm:pb-28">
        {/* Getting started, built to parloa.com's "Latest releases" bar, measure
            for measure: a grey strip (12 px in, 10 px corners, 20 px between
            its halves); a sideways label 18 px wide; three white cards 8 px
            apart (16 px in, 100 px tall at least); and the figures beside
            them, the first across the top over a 0.7 px hairline. Below
            1120 px of strip the figures go under the cards, and below 620 px
            everything stacks. */}
        <div className="reveal-fade mx-auto max-w-[80rem] px-5 sm:px-12" style={{ "--delay": "0.3s" } as CSSProperties}>
          <div className="@container tracking-[-0.01em]">
            <div className="flex flex-col items-stretch gap-5 rounded-sm bg-surface p-3 @[1120px]:flex-row">
              <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2 @[620px]:flex-row @[620px]:gap-3">
                <h2 className="flex shrink-0 items-center px-1 pt-1 @[620px]:w-[18px] @[620px]:justify-center @[620px]:p-0">
                  <span className="text-[12.3px] leading-[1.5] font-light whitespace-nowrap text-muted opacity-30 @[620px]:-rotate-90">Get started</span>
                </h2>
                <ol className="flex min-w-0 flex-1 flex-col gap-2 @[620px]:flex-row">
                  {STEPS.map(({ href, title, body }, i) => (
                    <li key={title} className="flex min-w-0 flex-1">
                      <Link
                        href={href}
                        className="flex min-h-[100px] w-full flex-col justify-between gap-3.5 rounded-sm bg-bg p-4 transition-shadow duration-[var(--speed-md)] hover:shadow-[0_0_0_1px_rgba(18,18,17,0.14),0_4px_14px_rgba(18,18,17,0.06)]"
                      >
                        <h3 className="text-[13.18px] leading-[1.4] font-medium [text-box:trim-both_cap_alphabetic]">
                          <b className="font-medium text-accent">Step {i + 1}</b> {title}
                        </h3>
                        <p className="text-[12.3px] leading-[1.5] font-light text-muted">{body}</p>
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
              <dl className="grid shrink-0 grid-cols-[repeat(2,max-content)] content-center gap-x-[26px] gap-y-[14px] p-3">
                {/* The first figure across the top, over a hairline. */}
                <div className="col-span-full flex flex-col gap-2.5 pb-3.5 shadow-[inset_0_-0.7px_0_var(--line)]">
                  <dt className="order-2 flex items-center gap-2 text-[12.3px] leading-[1.5] font-light whitespace-nowrap text-muted">
                    <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_35%,#7ee89a,#1ed760_55%,#0e8a3e)]" />
                    {HEADLINE_FIGURE.label}
                  </dt>
                  <dd className="order-1 font-serif text-[32px] leading-[1.2] font-[440] whitespace-nowrap tabular-nums [text-box:trim-both_cap_alphabetic]">{HEADLINE_FIGURE.value}</dd>
                </div>
                {START_FIGURES.map(({ value, label }) => (
                  <div key={value} className="flex items-center gap-2.5">
                    <dt className="order-2 text-[12.3px] leading-[1.5] font-light whitespace-nowrap text-muted">
                      {label[0]}
                      <br />
                      {label[1]}
                    </dt>
                    <dd className="order-1 font-serif text-[32px] leading-[1.2] font-[440] whitespace-nowrap [text-box:trim-both_cap_alphabetic]">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Sermon titles and points, on the real screens (landing/live-screens.tsx): always dark, whatever the theme. */}
      <Reveal as="section" id="points" className="bg-[#030d07] py-20 text-white sm:py-28">
        <div className="mx-auto max-w-[80rem] px-5 sm:px-12">
          <div className="grid gap-5 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h2 className="type-display"><Words text="Every point on screen, as it's preached." /></h2>
            </div>
            <p className="type-body text-white/70 lg:col-span-4 lg:col-start-9">No outline to type before the service. {APP_NAME} hears the title and each point, and your team stays in control.</p>
          </div>
          <PointScreens />
        </div>
      </Reveal>

      {/* Sermon summaries: the whole screen, the part of ReedArk that reaches the
          congregation. Very large type on a grainy green glow, the words in a
          block on the left. The full story is on its own page. */}
      <section className="sermon-glow relative isolate flex overflow-hidden text-[#f4f7f2] lg:min-h-svh">
        <Reveal className="relative mx-auto grid w-full max-w-[80rem] items-center gap-12 px-5 pt-24 sm:px-12 sm:pt-32 lg:grid-cols-2 lg:gap-8 lg:py-12">
          <div className="max-w-[35rem]">
            <Image src="/brand/companion-logo.svg" alt={`${APP_NAME} Companion`} width={1015} height={153} unoptimized className="reveal-fade mb-6 h-7 w-auto sm:h-8" />
            <h2 className="font-serif text-[clamp(1.5rem,8.5vw,4rem)] leading-[1.1] font-[440] tracking-[-0.0025em] lg:text-[clamp(3rem,4.44vw,4rem)]">
              <span className="whitespace-nowrap">
                <Words text="The sermon doesn't" />
              </span>
              <br />
              <span className="whitespace-nowrap">
                <Words text="end on Sunday." delay={0.24} />
              </span>
            </h2>
            <ul className="reveal-fade mt-6 list-disc space-y-1.5 pl-6 text-[18px] leading-[1.35] tracking-[-0.01em] sm:pl-8" style={{ "--delay": "0.5s" } as CSSProperties}>
              <li>{APP_NAME} drafts each sermon&apos;s summary with its scriptures</li>
              <li>Your pastor approves it before anyone reads it</li>
              <li>Members scan your QR code and read it all week</li>
              <li>Coming soon: AI integration, to help with the season you are in.</li>
            </ul>
            <Link
              href="/your-companion"
              className="reveal-fade type-button inline-flex h-[34px] items-center rounded-md bg-[#1ed760] px-3.5 text-black transition-transform duration-[var(--speed-md)] ease-[var(--ease-soft)] hover:scale-[1.03] mt-8 gap-1.5"
              style={{ "--delay": "0.65s" } as CSSProperties}
            >
              See how it works <ArrowRight size={14} />
            </Link>
          </div>
          {/* Very large and never whole: the section's edge cuts it off at the foot, on every screen. */}
          <div className="reveal-fade flex h-[20rem] items-start justify-center overflow-hidden sm:h-[22rem] lg:absolute lg:inset-y-0 lg:left-[50%] lg:h-auto lg:w-[min(48vw,46rem)] lg:overflow-visible" style={{ "--delay": "0.4s" } as CSSProperties}>
            <Image
              src="/brand/companion-phone-samsung.webp"
              alt={`${APP_NAME} Companion on a phone, showing a church's sermons`}
              width={1528}
              height={1519}
              sizes="(min-width: 1024px) 736px, 480px"
              className="h-auto w-[min(104vw,30rem)] max-w-none drop-shadow-[0_24px_40px_rgba(0,0,0,0.35)] lg:mt-[30vh] lg:w-full"
            />
          </div>
        </Reveal>
      </section>

      {/* Quotes from churches, after parloa.com's "Trusted by" slider. */}
      <TrustSlider />

      {/* Results, laid out after parloa.com's closing section: dark and full
          width; the headline across eight columns; a line and the buttons on
          the right, below it; then three figures along the foot, each with a
          thin line down its left side. Behind it, a media desk at a live
          event, tinted dark green so the white text reads on it. */}
      <section className="relative isolate overflow-hidden bg-[#030d07] py-24 text-white sm:py-32">
        <Image src="/landing/media-desk-live-event.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover" />
        {/* Turn the stage's reds and blues green, then darken, most where the headline sits. */}
        <div aria-hidden className="absolute inset-0 -z-10 bg-[#0d4a26] mix-blend-color" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#030d07]/90 via-[#030d07]/70 to-[#030d07]/85" />
        <Reveal className="relative mx-auto grid max-w-[80rem] px-5 sm:px-12 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-8 lg:pr-16">
            <Words text={`Results media teams see with ${APP_NAME}.`} />
          </h2>
          <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[222px]" style={{ "--delay": "0.6s" } as CSSProperties}>
            <p className="type-body text-white">
              Start free, connect the sound desk, and put your next service on screen without anyone searching for a verse or a lyric.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <StartLink className="type-button inline-flex h-[34px] items-center rounded-md bg-white px-3.5 text-black transition-opacity duration-[var(--speed-md)] hover:opacity-90" />
              <Link
                href="/contact?for=demo"
                className="type-button inline-flex h-[34px] items-center rounded-md border-[0.8px] border-white px-3.5 text-white transition-colors duration-[var(--speed-md)] hover:bg-white/10"
              >
                Book a demo
              </Link>
            </div>
          </div>
          <dl className="reveal-cascade mt-20 grid gap-5 sm:grid-cols-3 lg:col-span-12 lg:mt-[116px]" style={{ "--delay": "0.4s" } as CSSProperties}>
            {[
              { value: <>&lt; 500ms</>, label: "from the spoken reference to the screen", name: "Time to screen" },
              { value: "3X", label: "easier for any volunteer to use", name: "Ease of use" },
              { value: "24/7", label: "coverage, with instant support", name: "Coverage" },
            ].map((m) => (
              <div key={m.name} className="relative flex flex-col gap-4 pl-4">
                {/* The thin line down its left side. */}
                <span aria-hidden className="absolute inset-y-0 left-0 w-px bg-white/25" />
                <dt className="sr-only">{m.name}</dt>
                <dd className="type-display">{m.value}</dd>
                <dd className="type-small pr-12 text-white/60">{m.label}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>
      </main>

      <SiteFooter home />
    </div>
  );
}
