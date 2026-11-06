import { ArrowRight, AudioLines, BookOpen, ClipboardPaste, Languages, MonitorPlay, Music, Palette, Presentation, Quote, WifiOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ConsoleDemo } from "@/components/landing/console-demo";
import { BrowsersCard, SelfImprovingCard, StartServiceCard } from "@/components/landing/difference-cards";
import { ServiceMoment } from "@/components/landing/hero";
import { Reveal, Words } from "@/components/landing/reveal";
import { Haze } from "@/components/landing/haze";
import { Intro } from "@/components/landing/intro";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { TrustSlider } from "@/components/landing/trust";
import { APP_NAME, LEGAL, SITE_DESCRIPTION, SITE_TITLE, SITE_URL, SOCIAL } from "@/lib/brand";
import { DEFAULT_PRICE, FREE_SERVICE_HOURS } from "@/lib/plans";
import { JsonLd } from "@/lib/seo";

// The home page, laid out after parloa.com in ReedArk's own design system: a
// full-screen dark hero with one moment of a service playing beside the
// headline, then light sections that each say one thing (a mono label, a
// serif headline, a line or two, then cards), and a dark close with numbers.
// Motion is the reveal system in globals.css and components/landing/reveal.

const REASONS = [
  {
    title: "No experience needed for any volunteer.",
    body: "Click Start to automatically display Bible verses and song lyrics. Volunteers can run the entire service and take control with a click anytime.",
  },
  {
    title: "The AI powered platform self-improves.",
    body: "It learns your church’s song arrangements and improves worship recognition with every song added to the shared library.",
  },
  {
    title: "Runs in your browser. No installs required.",
    body: "Open in Chrome or Edge. Updates happen automatically, and your team can sign in from any computer and continue where they left off.",
  },
];

// Six from the Features page (src/app/features/page.tsx), in its words.
const HIGHLIGHTS = [
  { icon: Quote, title: "Quoted verses", body: "Scripture read or quoted from memory, with no reference said, is recognised from its words." },
  { icon: Languages, title: "Switch on request", body: "“Give me the NKJV” or “the New Living Translation”: it switches there and then." },
  { icon: ClipboardPaste, title: "Paste any lyrics", body: "From Google or a lyrics site, split into clean slides with the extra text taken out." },
  { icon: Palette, title: "Design your screen", body: "Fonts, colours, size and position. Pictures, videos or moving gradients behind the words, separately for scripture and lyrics." },
  { icon: WifiOff, title: "Keeps going offline", body: "If the internet drops, search still works and the transcript is saved, then sent when it's back." },
  { icon: AudioLines, title: "Follows the singing", body: "It listens and moves the lyrics line by line. Or let it only suggest, and you decide." },
]

// How it works, one part of the job each: what the page explains to someone
// (and a search engine) who has never seen a service run on it.
const HOW = [
  {
    icon: BookOpen,
    title: "Automatic scripture detection",
    body: "As the pastor preaches, it listens for Bible references however they're said, and for verses read or quoted from memory. Clear references go straight to the screen; anything uncertain waits for a click.",
  },
  {
    icon: Music,
    title: "Worship lyrics that follow the singing",
    body: "During praise and worship it hears which line is being sung and moves the lyrics with the congregation, line by line. Plan a playlist and it listens for those songs first, or let it only suggest the next slide.",
  },
  {
    icon: Languages,
    title: "Bible translation switching",
    body: "When the preacher asks for another translation, “read it in the New Living Translation”, the verse on screen switches there and then. KJV, NKJV, NLT, BSB and more, each with its publisher's credit line.",
  },
  {
    icon: Presentation,
    title: "Slides and multiple screens",
    body: "Announcements, pictures, videos, countdowns and imported PowerPoint, Google Slides or PDF decks run from the same console. Open the output on as many projectors and TVs as the building needs.",
  },
  {
    icon: MonitorPlay,
    title: "Livestream production",
    body: "Scripture and lyrics have their own full-screen and lower-third outputs on green, ready to key in vMix or OBS, each at a fixed address so the stream is set up once.",
  },
  {
    icon: WifiOff,
    title: "Works when the internet drops",
    body: "Bibles are kept on the computer after first use, so search and projection keep working offline. Listening reconnects by itself, and the transcript is sent when the connection is back.",
  },
];

// Getting started, under How it works.
const STEPS = [
  { href: "/signup", title: "Create your church's account", body: "Free, with no card. Pick the Bible translations your church reads." },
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

/** A section's small label, in the mono face. */
/** The serif headline every section leads with. */
const HEADLINE = "type-display";

export default async function Home() {
  const live = await liveStats();
  const verses = Math.max(live.verses, FLOOR.verses);
  const HEADLINE_FIGURE = { value: verses.toLocaleString("en-US"), label: "verses shown automatically" };
  // "20+" while the total is ours; the live count once it passes it.
  const churches = live.churches > FLOOR.churches ? String(live.churches) : `${FLOOR.churches}+`;
  /** Each label on two lines, as on parloa.com. */
  const START_FIGURES = [{ value: churches, label: ["Active churches", "across Nigeria"] }];

  return (
    <div className="min-h-dvh bg-surface">
      <Intro />
      {/* Fixed text from this file only (no user input), so it can go in as is. */}
      <JsonLd data={STRUCTURED_DATA} />
      <SiteHeader home />

      <main>

      {/* Hero: always dark, whatever the theme. */}
      <section className="relative isolate overflow-hidden bg-[#030d07] text-white">
        <Haze />
        <Reveal className="relative mx-auto flex min-h-[100svh] max-w-[80rem] flex-col justify-end gap-12 px-5 pt-36 pb-14 sm:px-12 sm:pb-20 lg:flex-row lg:items-end lg:justify-between lg:pb-9 lg:[html[data-promo=open]_&]:pb-[104px]">
          {/* After parloa.com's hero: the button 42 px under the headline, 36 px
              off the foot (and clear of the offer bar while it's showing). The
              headline is wider than Parloa's 582 px so ours keeps to three lines. */}
          <div className="max-w-[660px]">
            <h1 className={HEADLINE}>
              <Words text="The smartest AI-powered projection tool for church media teams" delay={0.15} />
            </h1>
            <div className="reveal-fade mt-[42px] flex flex-wrap gap-2.5" style={{ "--delay": "1.1s" } as CSSProperties}>
              <StartLink className="type-button inline-flex h-[34px] items-center rounded-md bg-[#1ed760] px-3.5 text-black transition-transform duration-[var(--speed-md)] ease-[var(--ease-soft)] hover:scale-[1.03]" />
              <a
                href="#platform"
                className="type-button inline-flex h-[34px] items-center gap-2 rounded-md bg-white/10 px-3.5 text-white ring-1 ring-white/15 backdrop-blur transition-colors duration-[var(--speed-md)] hover:bg-white/18"
              >
                See it work <ArrowRight size={14} />
              </a>
            </div>
          </div>
          <div className="reveal-fade lg:pb-1" style={{ "--delay": "1.3s" } as CSSProperties}>
            <ServiceMoment />
          </div>
        </Reveal>
      </section>

      {/* The difference: three reasons, laid out after cursor.com's "Stay on the
          frontier": the headline, then three cards 10 px apart with 4 px corners (one column
          until there's room for three), each its title and line, then
          its media edge to edge at the foot, level across the row. */}
      <Reveal as="section" className="bg-bg pt-24 pb-12 sm:pt-32">
        <div className="mx-auto grid max-w-[80rem] px-5 sm:px-12 lg:grid-cols-12 lg:gap-x-5">
          {/* Wider than Parloa's seven columns (ten on smaller desktops,
              eight on wide ones), so the headline stays on two lines. */}
          <div className="lg:col-span-10 xl:col-span-8">
            <h2 className="type-display">
              <Words text={`Why media teams trust ${APP_NAME} for projection every week.`} />
            </h2>
          </div>
        </div>
      </Reveal>
      <Reveal as="section" className="bg-bg pb-24 sm:pb-32">
        <ul className="reveal-cascade mx-auto grid max-w-[80rem] gap-2.5 px-5 sm:px-12 lg:grid-cols-3" style={{ "--delay": "0.3s" } as CSSProperties}>
          {REASONS.map(({ title, body }, i) => (
            <li key={title} className="flex flex-col overflow-hidden rounded-[4px] bg-surface">
              <div className="p-[18px]">
                <h3 className="type-title">{title}</h3>
                <p className="mt-4 type-body text-muted">{body}</p>
              </div>
              {/* The media: a moment of the product, on a dark grey panel. */}
              <div className="mt-auto">{i === 0 ? <StartServiceCard /> : i === 1 ? <SelfImprovingCard /> : <BrowsersCard />}</div>
            </li>
          ))}
        </ul>
      </Reveal>

      {/* The app in action, laid out after parloa.com's "The Platform":
          a 12-column head (label and headline on the left, a short line on
          the right, level with the headline's foot), then one wide media
          panel with 10 px corners. Content 1184 px wide at most. */}
      <Reveal as="section" id="platform" className="scroll-mt-16 bg-bg pt-24 sm:pt-32">
        <div className="mx-auto grid max-w-[80rem] gap-6 px-5 sm:px-12 lg:grid-cols-12 lg:gap-x-5">
          <div className="lg:col-span-8">
            <h2 className="type-display">
              <Words text="The AI powered projection tool your media team deserves." />
            </h2>
          </div>
          <div className="reveal-fade lg:col-span-4 lg:col-start-9 lg:self-end">
            <p className="type-body text-muted">
              {APP_NAME} AI handles scripture and lyric projection automatically, so your media team can focus on creating a seamless service experience.
            </p>
            {/* A plain underlined link with an arrow, after figma.com's "Explore Figma's agent". */}
            <Link
              href="/features"
              className="group mt-6 inline-flex items-center gap-1.5 text-[18px] leading-[1.4] font-[330] underline decoration-1 underline-offset-[5px] transition-colors hover:text-accent"
            >
              See features
              <ArrowRight size={18} strokeWidth={1.5} className="transition-transform duration-[var(--speed-md)] group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </Reveal>
      <Reveal as="section" className="bg-bg pt-12 pb-24 sm:pt-16 sm:pb-32">
        <div className="reveal-fade mx-auto max-w-[80rem] px-5 sm:px-12" style={{ "--delay": "0.1s" } as CSSProperties}>
          <ConsoleDemo />
        </div>
        {/* Getting started, built to parloa.com's "Latest releases" bar, measure
            for measure: a grey strip (12 px in, 10 px corners, 20 px between
            its halves); a sideways label 18 px wide; three white cards 8 px
            apart (16 px in, 100 px tall at least); and the figures beside
            them, the first across the top over a 0.7 px hairline. Below
            1120 px of strip the figures go under the cards, and below 620 px
            everything stacks. */}
        <div className="reveal-fade mx-auto mt-6 max-w-[80rem] px-5 sm:px-12" style={{ "--delay": "0.3s" } as CSSProperties}>
          <div className="@container tracking-[-0.01em]">
            <div className="flex flex-col items-stretch gap-5 rounded-[4px] bg-surface p-3 @[1120px]:flex-row">
              <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2 @[620px]:flex-row @[620px]:gap-3">
                <h2 className="flex shrink-0 items-center px-1 pt-1 @[620px]:w-[18px] @[620px]:justify-center @[620px]:p-0">
                  <span className="text-[12.3px] leading-[1.5] font-light whitespace-nowrap text-muted opacity-30 @[620px]:-rotate-90">Get started</span>
                </h2>
                <ol className="flex min-w-0 flex-1 flex-col gap-2 @[620px]:flex-row">
                  {STEPS.map(({ href, title, body }, i) => (
                    <li key={title} className="flex min-w-0 flex-1">
                      <Link
                        href={href}
                        className="flex min-h-[100px] w-full flex-col justify-between gap-3.5 rounded-[4px] bg-bg p-4 transition-shadow duration-[var(--speed-md)] hover:shadow-[0_0_0_1px_rgba(18,18,17,0.14),0_4px_14px_rgba(18,18,17,0.06)]"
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

      {/* How it works: each part of the job in a sentence or two, in the
          Features page's tile panel, then getting started in three steps. */}
      <Reveal as="section" id="how-it-works" className="scroll-mt-16 bg-bg pb-24 sm:pb-32">
        <div className="mx-auto max-w-[80rem] px-5 sm:px-12">
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
            <h2 className="type-display lg:col-span-8">
              <Words text="Church presentation software that follows the service." />
            </h2>
            <p className="reveal-fade type-body text-muted lg:col-span-4 lg:col-start-9 lg:self-end">
              Scripture, worship lyrics, slides and every screen, from one console in the browser. Every part works by hand too, and the{" "}
              <Link href="/faq" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                frequently asked questions
              </Link>{" "}
              cover the details.
            </p>
          </div>
          <div className="reveal-fade mt-12 rounded-3xl bg-bg p-1.5 shadow-[0_4px_30px_rgba(18,18,17,0.06)] ring-1 ring-line" style={{ "--delay": "0.4s" } as CSSProperties}>
            <div className="grid gap-1 overflow-hidden rounded-2xl sm:grid-cols-2 lg:grid-cols-3">
              {HOW.map(({ icon: Icon, title, body }) => (
                <div key={title} className="flex flex-col gap-8 bg-surface p-6 transition-colors duration-200 hover:bg-surface-2">
                  <Icon size={19} className="text-ink" />
                  <div>
                    <h3 className="type-title">{title}</h3>
                    <p className="mt-3 type-body text-muted">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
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
              href="/sermon-summaries"
              className="reveal-fade group mt-8 inline-flex h-[61px] items-center gap-2 rounded-full bg-[#1ed760] px-7 text-[18px] font-medium tracking-[-0.02em] text-black transition-transform duration-[var(--speed-md)] hover:scale-[1.02] active:scale-[0.98]"
              style={{ "--delay": "0.65s" } as CSSProperties}
            >
              See how it works
              <ArrowRight size={18} strokeWidth={2} className="transition-transform duration-[var(--speed-md)] group-hover:translate-x-0.5" />
            </Link>
          </div>
          {/* Very large and never whole: the section's edge cuts it off at the foot, on every screen. */}
          <div className="reveal-fade flex h-[20rem] items-start justify-center overflow-hidden sm:h-[22rem] lg:absolute lg:inset-y-0 lg:left-[56%] lg:h-auto lg:w-[min(34vw,32rem)] lg:overflow-visible" style={{ "--delay": "0.4s" } as CSSProperties}>
            <Image
              src="/brand/companion-phone.webp"
              alt={`${APP_NAME} Companion on a phone, showing a church's sermons`}
              width={1200}
              height={2000}
              sizes="(min-width: 1024px) 512px, 320px"
              className="h-auto w-[min(72vw,20rem)] max-w-none drop-shadow-[0_24px_40px_rgba(0,0,0,0.35)] lg:mt-[28vh] lg:w-full"
            />
          </div>
        </Reveal>
      </section>

      {/* Quotes from churches, after parloa.com's "Trusted by" slider. */}
      <TrustSlider />

      {/* The small things. */}
      {/* On the page's grey, so the white frame of the tiles shows, as on the Features page. */}
      <Reveal as="section">
        <div className="mx-auto max-w-[76rem] px-5 py-28 sm:px-8 sm:py-32">
          <h2 className={`${HEADLINE} max-w-[40rem]`}>
            <Words text="The small things that make Sunday calmer." />
          </h2>
          {/* The Features page's card style: one rounded panel of soft tiles with hairline gaps. */}
          <div className="reveal-fade mt-14 rounded-3xl bg-bg p-1.5 shadow-[0_4px_30px_rgba(18,18,17,0.04)]" style={{ "--delay": "0.4s" } as CSSProperties}>
            <ul className="grid gap-1 overflow-hidden rounded-2xl sm:grid-cols-2 lg:grid-cols-3">
              {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex flex-col gap-6 bg-surface p-6 transition-colors duration-200 hover:bg-surface-2">
                  <Icon size={19} className="text-ink" />
                  <div>
                    <h3 className="text-lg leading-snug font-semibold">{title}</h3>
                    <p className="mt-1.5 text-[15px] leading-snug text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>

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
                href="/pricing"
                className="type-button inline-flex h-[34px] items-center rounded-md border-[0.8px] border-white px-3.5 text-white transition-colors duration-[var(--speed-md)] hover:bg-white/10"
              >
                See pricing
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
