import Link from "next/link";
import { FollowDemo, HearDemo, SlidesDemo, TranslationDemo } from "@/components/landing/demo";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME, SITE_DESCRIPTION, SITE_URL } from "@/lib/brand";
import { DEFAULT_PRICE, formatPrice } from "@/lib/plans";
import { getSessionUser } from "@/lib/supabase/server";

// The home page: one headline, the product working, then each console with
// its own demo. White page, one accent, type and space do the work; the
// demos are built from the app's own renderer, so what they show is what
// the projector shows.

// The three consoles, each with what it does and its demo.
const CONSOLES = [
  {
    name: "Scriptures",
    title: "Hears the reference, shows the verse.",
    body: "As the preacher cites a verse, it's picked out of the sermon and put on the screen in under a second. Say the translation and it switches.",
    points: ["Every way a reference is said: “John 3:16”, “chapter three, verse sixteen”, “verse seventeen”", "Eleven translations built in; the preacher's choice on request", "Search any verse, step through the chapter, type a verse number to jump"],
    Demo: TranslationDemo,
  },
  {
    name: "Song Lyrics",
    title: "Follows the singing, line by line.",
    body: "Start worship and the lyrics move with the team. It learns the order your church sings each song, and recognises songs in your own language once it has heard them.",
    points: ["Paste lyrics from anywhere; they're split into clean slides", "Playlists for the songs you've planned, listened for first", "Change a line for today when the choir sings it differently"],
    Demo: FollowDemo,
  },
  {
    name: "Slides",
    title: "Announcements, pictures, a countdown.",
    body: "Presentations for the notices before the service: text, pictures and video, with a countdown to the start, played round on their own.",
    points: ["Works with a presenter remote", "Pictures from a phone, resized on the way up", "Your church's look on every slide"],
    Demo: SlidesDemo,
  },
];

const STEPS = [
  { title: "Set up your church", body: "Create an account, name your church and invite the media team. It takes a few minutes." },
  { title: "Connect the sound", body: "Pick the sound desk feed in Chrome or Edge, and open the output page on the projector or in vMix." },
  { title: "Start the service", body: "Press Start. It follows the sermon and the singing; click anything to show it yourself." },
];

const MORE = [
  ["Projector and livestream", "One output page for the projector, and green-screen lower thirds for vMix and OBS."],
  ["Your church's look", "Fonts, colours, backgrounds, pictures and video, for scripture and for songs."],
  ["Keeps going offline", "Search still works from the saved Bible; everything saves and syncs when the internet is back."],
  ["Every service, saved", "The full transcript, with each verse and song marked where it happened."],
  ["Weekly summary", "An email every Monday: the scriptures shown and the songs sung."],
  ["A team, not a login", "Invite operators with a code; admins manage the church."],
  ["Nothing to install", "Runs in the browser on Windows, Mac or Chromebook, from any computer."],
  ["Song report", "The songs sung between two dates with their CCLI numbers, for the licence report."],
];

export const metadata = { alternates: { canonical: "/" } };

// What search engines read about the product (schema.org), alongside the page.
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: APP_NAME, url: SITE_URL, logo: `${SITE_URL}/brand/app-icon-512.png` },
    {
      "@type": "SoftwareApplication",
      name: APP_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      applicationCategory: "MultimediaApplication",
      applicationSubCategory: "Church presentation software",
      operatingSystem: "Windows, macOS, ChromeOS (web browser)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free plan" },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    { "@type": "WebSite", name: APP_NAME, url: SITE_URL, publisher: { "@id": `${SITE_URL}/#organization` } },
  ],
};

const primary = "label-caps inline-flex h-12 items-center rounded-full bg-ink px-7 text-xs text-bg transition hover:opacity-85";
const secondary = "label-caps inline-flex h-12 items-center rounded-full px-6 text-xs text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] transition hover:shadow-[inset_0_0_0_1px_var(--ink)]";

export default async function Home() {
  // Everyone sees the home page; signed in, the header offers the console.
  const signedIn = !!(await getSessionUser());

  return (
    <div className="min-h-dvh bg-bg">
      {/* Fixed text from this file only (no user input), so it can go in as is. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
      <SiteHeader home signedIn={signedIn} />

      {/* Hero: the claim, then the product doing it. */}
      <section className="mx-auto max-w-[64rem] px-5 pt-40 sm:px-8 sm:pt-48">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-muted">Church presentation software</p>
          <h1 className="mt-4 text-[2.6rem] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[3.6rem] lg:text-[4.2rem]">
            Every verse on screen, the moment it&apos;s preached.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-snug text-muted sm:text-xl">
            {APP_NAME} listens to the sermon and the singing, and puts the Bible verse and the lyrics on your projector and livestream as they happen. Nothing to install.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className={primary}>
              Set up your church
            </Link>
            <Link href="/pricing" className={secondary}>
              Free to start
            </Link>
          </div>
        </div>
        <div className="mt-16 sm:mt-20">
          <HearDemo />
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-muted">
          {["Spoken to screen in under a second", "Eleven Bible translations", "Works with vMix and OBS", "Chrome or Edge, any computer"].map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>

      {/* The three consoles. */}
      <section id="consoles" className="mx-auto max-w-[64rem] scroll-mt-28 px-5 pt-32 sm:px-8 sm:pt-44">
        <h2 className="max-w-2xl text-3xl leading-[1.08] font-medium tracking-[-0.03em] sm:text-[2.75rem]">One service, three consoles.</h2>
        <p className="mt-4 max-w-xl text-lg text-muted">Scriptures for the sermon, Song Lyrics for worship, Slides for everything else. The media desk moves between them; the screen never notices.</p>
        <div className="mt-16 space-y-24 sm:mt-24 sm:space-y-32">
          {CONSOLES.map(({ name, title, body, points, Demo }, i) => (
            // The demo takes the wider column, whichever side it's on.
            <div key={name} className={`grid items-center gap-10 lg:gap-16 ${i % 2 ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}`}>
              <div className={i % 2 ? "lg:order-2" : ""}>
                <p className="text-sm font-semibold text-accent">{name}</p>
                <h3 className="mt-3 text-2xl leading-tight font-medium tracking-[-0.02em] sm:text-3xl">{title}</h3>
                <p className="mt-4 text-[17px] leading-snug text-muted">{body}</p>
                <ul className="mt-6 space-y-2.5 border-t border-line pt-6 text-[15px] leading-snug">
                  {points.map((p) => (
                    <li key={p} className="flex gap-3">
                      <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-ink" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={i % 2 ? "lg:order-1" : ""}>
                <Demo />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works. */}
      <section id="how" className="mx-auto max-w-[64rem] scroll-mt-28 px-5 pt-32 sm:px-8 sm:pt-44">
        <h2 className="text-3xl leading-[1.08] font-medium tracking-[-0.03em] sm:text-[2.75rem]">Up and running in three steps.</h2>
        <ol className="mt-12 grid gap-10 border-t border-line pt-10 sm:grid-cols-3 sm:gap-8">
          {STEPS.map(({ title, body }, i) => (
            <li key={title}>
              <span className="font-mono text-sm text-faint tabular-nums">0{i + 1}</span>
              <h3 className="mt-3 text-xl leading-tight font-medium tracking-[-0.01em]">{title}</h3>
              <p className="mt-2 text-[15px] leading-snug text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* The rest, plainly. */}
      <section className="mx-auto max-w-[64rem] px-5 pt-32 sm:px-8 sm:pt-44">
        <h2 className="text-3xl leading-[1.08] font-medium tracking-[-0.03em] sm:text-[2.75rem]">And the rest.</h2>
        <dl className="mt-12 grid gap-x-12 gap-y-8 border-t border-line pt-10 sm:grid-cols-2">
          {MORE.map(([title, body]) => (
            <div key={title}>
              <dt className="text-[17px] font-medium">{title}</dt>
              <dd className="mt-1 text-[15px] leading-snug text-muted">{body}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Pricing, in one breath, and the close. */}
      <section className="mx-auto max-w-[64rem] px-5 pt-32 pb-32 sm:px-8 sm:pt-44 sm:pb-44">
        <div className="border-t border-line pt-10">
          <p className="text-sm font-semibold text-muted">Pricing</p>
          <p className="mt-3 max-w-2xl text-2xl leading-snug font-medium tracking-[-0.02em] sm:text-3xl">
            Free for everything that puts words on screen. Paid, {formatPrice(DEFAULT_PRICE.monthly, "USD")} a month, for video slides and unlimited designs and presentations.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className={primary}>
              Set up your church
            </Link>
            <Link href="/pricing" className={secondary}>
              Compare plans
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter home />
    </div>
  );
}
