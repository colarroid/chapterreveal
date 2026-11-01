import Link from "next/link";
import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

// Demo videos, in the blog's layout. None yet: the page says so, and stays out
// of search results until the first video is up (set `index` then).

export const metadata = pageMetadata({
  title: "Demo videos: ReedArk in a real service",
  description: `Short videos of ${APP_NAME} at work: verses on screen as they're preached, lyrics that follow the singing, and setting up the projector and livestream.`,
  path: "/videos",
  index: false,
});

export default async function VideosPage() {
  const signedIn = !!(await getSessionUser());
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  const link = "underline decoration-line underline-offset-4 hover:decoration-ink";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Demo videos", path: "/videos" })} />
      <SiteHeader signedIn={signedIn} light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
            Demo videos
          </p>
          <h1 className="type-hero">
            <Words text="See it run a real service." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px] lg:self-end" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body text-muted">Short videos of {APP_NAME} at work, from the first reference of the sermon to the last song of worship.</p>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] px-5 pb-28 sm:px-12">
        <Reveal as="section">
          <div className="reveal-fade grid gap-8 rounded-[10px] bg-surface p-5 sm:p-[30px] lg:grid-cols-2 lg:gap-x-5" style={{ "--delay": "0.2s" } as CSSProperties}>
            <div className="flex flex-col justify-between gap-10 lg:pr-12">
              <div>
                <p className="type-eyebrow text-muted">Coming soon</p>
                <h2 className="mt-14 type-display">The first videos are on their way.</h2>
              </div>
              <div>
                <p className="type-body text-muted">
                  Until then, try the live demo on the{" "}
                  <Link href="/#platform" className={link}>
                    home page
                  </Link>
                  , read{" "}
                  <Link href="/#how-it-works" className={link}>
                    how it works
                  </Link>
                  , or{" "}
                  <Link href="/contact" className={link}>
                    ask us for a walkthrough
                  </Link>{" "}
                  with your media team.
                </p>
                <div className="mt-6">
                  <Link href="/#platform" className={`${button} bg-ink text-bg hover:opacity-90`}>
                    Watch the live demo
                  </Link>
                </div>
              </div>
            </div>
            <div className="relative isolate aspect-video overflow-hidden rounded-[6px] bg-[#030d07] lg:aspect-square">
              <Haze />
            </div>
          </div>
        </Reveal>
      </main>

      <section className="relative isolate overflow-hidden bg-[#030d07] py-24 text-white sm:py-32">
        <Haze />
        <Reveal className="relative mx-auto grid max-w-[80rem] gap-10 px-5 sm:px-12 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-7">
            <Words text="Ready for Sunday?" />
          </h2>
          <div className="reveal-fade lg:col-span-4 lg:col-start-9 lg:self-end" style={{ "--delay": "0.5s" } as CSSProperties}>
            <p className="type-body text-white/80">Start free, connect the sound desk, and put your next service on screen without anyone searching for a verse or a lyric.</p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link href={signedIn ? "/dashboard" : "/signup"} className={`${button} bg-white text-black hover:opacity-90`}>
                {signedIn ? "Open console" : "Set up your church"}
              </Link>
              <Link href="/contact" className={`${button} border-[0.8px] border-white text-white hover:bg-white/10`}>
                Talk to us
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
      <SiteFooter />
    </div>
  );
}
