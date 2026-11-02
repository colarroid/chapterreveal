import Link from "next/link";
import type { CSSProperties } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { VIDEOS } from "@/lib/videos";

// Demo videos, laid out after parloa.com/webinars, measure for measure: the
// big hero (a label, the serif headline over seven columns, a line on the
// right); then a section with its heading over four columns on the left and
// the videos down the right seven, 20 px apart. Each video is a grey card (12
// px in, 10 px corners): a 263 px square cover, then 42 px along, two small
// mono tags, the title in 20 px medium, and Watch now 64 px below.
//
// No videos yet (src/lib/videos.ts): one card says so. The page stays out of
// search results until the first video is up (set `index` then).

export const metadata = pageMetadata({
  title: "Demo videos: ReedArk in a real service",
  description: `Short videos of ${APP_NAME} at work: verses on screen as they're preached, lyrics that follow the singing, and setting up the projector and livestream.`,
  path: "/videos",
  index: false,
});

const button = "type-button inline-flex h-[34px] w-fit items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";

/** A video's cover: the logo and its words in the serif, on the hero's green. */
function Cover({ words }: { words: string }) {
  return (
    <div className="relative isolate flex aspect-square w-full shrink-0 flex-col items-center justify-center gap-3 overflow-hidden rounded-[6px] bg-[#030d07] p-6 text-center text-white sm:w-[263px]">
      <Haze />
      <BrandLogo className="relative h-5" />
      <p className="relative font-serif text-[34px] leading-[1.05] font-[440] tracking-[-0.01em]">{words}</p>
    </div>
  );
}

/** One video, as a card: the cover, then its tags, title and button. */
function Card({ href, cover, tags, title, action, external }: { href: string; cover: string; tags: [string, string]; title: string; action: string; external?: boolean }) {
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="group flex flex-col gap-6 rounded-[10px] bg-surface p-3 transition-colors duration-[var(--speed-md)] hover:bg-surface-2 sm:flex-row sm:gap-[42px]"
    >
      <Cover words={cover} />
      <div className="flex flex-col justify-center gap-16 px-1 pb-3 sm:px-0 sm:pr-3 sm:pb-0">
        <div className="flex flex-col gap-6">
          <p className="flex flex-wrap gap-x-[22px] gap-y-2 font-mono text-[12px] leading-[1.2] font-light">
            <span>{tags[0]}</span>
            <span className="text-muted opacity-70">{tags[1]}</span>
          </p>
          <h3 className="text-[20px] leading-[1.4] font-medium">{title}</h3>
        </div>
        <span className={`${button} bg-ink text-bg group-hover:opacity-90`}>{action}</span>
      </div>
    </Link>
  );
}

export default function VideosPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Demo videos", path: "/videos" })} />
      <SiteHeader light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[86px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
            Demo videos
          </p>
          <h1 className="type-hero">
            <Words text="Learn from the people building it." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px] lg:self-end" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body">Short videos of {APP_NAME} at work, from the first reference of the sermon to the last song of worship.</p>
        </div>
      </Reveal>

      <main>
        <Reveal as="section" className="mx-auto grid max-w-[80rem] gap-10 px-5 py-24 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:py-32">
          <h2 className="type-display lg:col-span-4">
            <Words text="Watch on demand" />
          </h2>
          <div className="reveal-cascade grid gap-5 lg:col-span-7 lg:col-start-6" style={{ "--delay": "0.3s" } as CSSProperties}>
            {VIDEOS.length > 0 ? (
              VIDEOS.map((v) => <Card key={v.url} href={v.url} external cover={v.cover} tags={["Available now", v.length]} title={v.title} action="Watch now" />)
            ) : (
              <Card href="/#platform" cover="Coming soon" tags={["Coming soon", "On demand"]} title="The first demo videos are on their way. Until then, try the live demo on the home page." action="Watch the live demo" />
            )}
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
              <StartLink className={`${button} bg-white text-black hover:opacity-90`} />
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
