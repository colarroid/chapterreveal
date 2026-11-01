import Link from "next/link";
import type { CSSProperties } from "react";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "About us: church presentation software built for the media desk",
  description: `Why ${APP_NAME} exists, who it's for and how we build it: verses and lyrics on screen as they're said and sung, Bibles used with permission, no recordings kept.`,
  path: "/about",
});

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
      </main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
