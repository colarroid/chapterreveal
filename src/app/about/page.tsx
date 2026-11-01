import Link from "next/link";
import type { CSSProperties } from "react";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME, LEGAL } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "About us: church presentation software built for the media desk",
  description: `Why ${APP_NAME} exists, who it's for and how we build it: verses and lyrics on screen as they're said and sung, Bibles used with permission, no recordings kept.`,
  path: "/about",
});

const PRINCIPLES: [string, string][] = [
  [
    "The media desk stays in charge",
    `${APP_NAME} does the searching and typing, not the deciding. Auto puts clear references straight up; anything uncertain waits for a click, and one key blanks the screen.`,
  ],
  [
    "Bibles used with permission",
    "Every translation we offer is public domain or used with the publisher's permission, and each one shows its publisher's credit line on screen.",
  ],
  [
    "Transcripts, never recordings",
    "What the service says is turned into text as it's spoken. The audio itself is never kept, and listening starts only when someone starts the service.",
  ],
  [
    "Made for real church internet",
    "Bibles are kept on the computer after first use, so search and verses keep working when the connection drops, and the transcript catches up when it's back.",
  ],
];

const FOR: [string, string][] = [
  ["Media teams and volunteers", "One console for scripture, lyrics, slides and every screen, simple enough for a new volunteer on their first Sunday."],
  ["Pastors and preachers", "Preach from any translation and move through the passage freely. The verses follow, without a script sent ahead."],
  ["Livestream and production crews", "Full-screen and lower-third outputs on green for vMix and OBS, each at its own fixed address."],
];

export default async function AboutPage() {
  const signedIn = !!(await getSessionUser());
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  const link = "underline decoration-line underline-offset-4 transition-colors hover:decoration-ink";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "About", path: "/about" })} />
      <SiteHeader signedIn={signedIn} light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
            About
          </p>
          <h1 className="type-hero">
            <Words text={`About ${APP_NAME}.`} />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px]" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body">
            {APP_NAME} is church presentation software that listens. It hears the sermon and the worship, and puts the Bible verses and lyrics on your projector and livestream as they&apos;re said and sung.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Link href="/features" className={`${button} bg-ink text-bg hover:opacity-90`}>
              See what it does
            </Link>
            <Link href="/contact" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
              Talk to us
            </Link>
          </div>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-28 px-5 pt-12 pb-28 sm:px-12 sm:space-y-32 sm:pt-16">
        <Reveal as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display-sm lg:col-span-5">
            <Words text="Why we built it." />
          </h2>
          <div className="reveal-fade space-y-5 type-body text-muted lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
            <p>
              In most churches, someone at the back is racing the preacher: listening for a reference, typing it in, finding the translation, and getting it on screen before the moment has passed. Worship is the same, a slide at a time, guessing which verse the
              band will go to next.
            </p>
            <p>
              {APP_NAME} takes that race away. The preacher says the reference, or simply reads the verse, and it&apos;s up in under a second. The singing moves the lyrics. The media team is free to watch the room, fix what matters and run the rest of the service.
            </p>
            <p>
              It replaces the stack of tools a media desk usually juggles: a Bible program, a lyrics program, PowerPoint and the livestream titles, all in one console in the browser. See the{" "}
              <Link href="/features" className={link}>
                full list of features
              </Link>
              .
            </p>
          </div>
        </Reveal>

        <Reveal as="section">
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
            <h2 className="type-display-sm lg:col-span-7">
              <Words text="How we work." />
            </h2>
            <p className="reveal-fade type-body text-muted lg:col-span-4 lg:col-start-9 lg:self-end">The promises behind every feature.</p>
          </div>
          <div className="reveal-fade mt-12 rounded-3xl bg-bg p-1.5 shadow-[0_4px_30px_rgba(18,18,17,0.06)] ring-1 ring-line" style={{ "--delay": "0.4s" } as CSSProperties}>
            <div className="grid gap-1 overflow-hidden rounded-2xl sm:grid-cols-2">
              {PRINCIPLES.map(([title, body]) => (
                <div key={title} className="bg-surface p-6 transition-colors duration-200 hover:bg-surface-2">
                  <h3 className="type-title">{title}</h3>
                  <p className="mt-3 type-body text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display-sm lg:col-span-5">
            <Words text="Who it's for." />
          </h2>
          <div className="reveal-fade space-y-8 lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
            {FOR.map(([title, body]) => (
              <div key={title}>
                <h3 className="type-title">{title}</h3>
                <p className="mt-3 type-body text-muted">{body}</p>
              </div>
            ))}
            <p className="type-body text-muted">
              It suits churches of every size, from a single projector to a full livestream. Every feature is on every plan; the{" "}
              <Link href="/pricing" className={link}>
                pricing page
              </Link>{" "}
              explains Free and Pro, and the{" "}
              <Link href="/faq" className={link}>
                frequently asked questions
              </Link>{" "}
              cover how it works on a Sunday.
            </p>
          </div>
        </Reveal>

        <Reveal as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display-sm lg:col-span-5">
            <Words text="Who we are." />
          </h2>
          <div className="reveal-fade space-y-5 type-body text-muted lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
            <p>
              {APP_NAME} is made and run by {LEGAL.operator}. We build it alongside the churches that use it every week, and what we hear from their media teams decides what comes next.
            </p>
            <p>
              Questions, a demo for your team, or a feature your church needs?{" "}
              <Link href="/contact" className={link}>
                Contact the {APP_NAME} team
              </Link>{" "}
              or write to <a href={`mailto:${LEGAL.contactEmail}`} className={link}>{LEGAL.contactEmail}</a>.
            </p>
          </div>
        </Reveal>

        <Reveal as="section" className="grid gap-6 border-t border-line pt-24 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-7">
            <Words text="Ready for Sunday?" />
          </h2>
          <div className="reveal-fade lg:col-span-4 lg:col-start-9 lg:self-end" style={{ "--delay": "0.5s" } as CSSProperties}>
            <p className="type-body text-muted">Start free, with no card. You need a computer with a modern browser, the sound desk feed, and a projector.</p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link href={signedIn ? "/dashboard" : "/signup"} className={`${button} bg-ink text-bg hover:opacity-90`}>
                {signedIn ? "Open console" : "Set up your church"}
              </Link>
              <Link href="/pricing" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
                See pricing
              </Link>
            </div>
          </div>
        </Reveal>
      </main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
