import { Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { APP_NAME, SITE_URL } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { CATEGORIES, VIDEOS, type DemoVideo } from "@/lib/videos";

// Demo videos, laid out after parloa.com/webinars, measure for measure: the
// big hero (a label, the serif headline over seven columns, a line on the
// right); then a section with its heading over four columns on the left and
// the videos down the right seven, 20 px apart, one section for each category
// (src/lib/videos.ts) that has a video. Each video is a grey card (12 px in, 10
// px corners): its thumbnail, then two small mono tags, the title in 20 px
// medium, and Watch now below.

export const metadata = pageMetadata({
  title: "Demo videos: ReedArk in a real service",
  description: `Short videos of ${APP_NAME} at work: verses on screen as they're preached, lyrics that follow the singing, and setting up the projector and livestream.`,
  path: "/videos",
});

const button = "type-button inline-flex h-[34px] w-fit items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";

/** One video, as a card: its thumbnail, then its tags, title and button. */
function Card({ video }: { video: DemoVideo }) {
  return (
    <a
      href={video.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-6 rounded-[10px] bg-surface p-3 transition-colors duration-[var(--speed-md)] hover:bg-surface-2 sm:flex-row sm:items-center sm:gap-8"
    >
      <span className="relative block aspect-video w-full shrink-0 overflow-hidden rounded-[6px] bg-[#030d07] sm:w-[300px]">
        <Image src={video.thumbnail} alt="" fill sizes="(min-width: 640px) 300px, 100vw" className="object-cover" />
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-black/70 text-white transition-transform duration-[var(--speed-md)] group-hover:scale-110">
            <Play size={18} fill="currentColor" className="ml-0.5" />
          </span>
        </span>
      </span>
      <div className="flex min-w-0 flex-col gap-6 px-1 pb-3 sm:px-0 sm:py-2 sm:pr-3">
        <div className="flex flex-col gap-4">
          <p className="flex flex-wrap gap-x-[22px] gap-y-2 font-mono text-[12px] leading-[1.2] font-light">
            <span>Available now</span>
            <span className="text-muted opacity-70">{video.length}</span>
          </p>
          <h3 className="text-[20px] leading-[1.4] font-medium">{video.title}</h3>
        </div>
        <span className={`${button} bg-ink text-bg group-hover:opacity-90`}>Watch now</span>
      </div>
    </a>
  );
}

/** For search results: each video, with its thumbnail, length and date. */
const VIDEO_DATA = {
  "@context": "https://schema.org",
  "@graph": VIDEOS.map((v) => ({
    "@type": "VideoObject",
    name: v.title,
    description: v.about,
    thumbnailUrl: `${SITE_URL.replace(/\/$/, "")}${v.thumbnail}`,
    uploadDate: v.uploaded,
    duration: v.duration,
    contentUrl: v.url,
  })),
};

export default function VideosPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Demo videos", path: "/videos" })} />
      <JsonLd data={VIDEO_DATA} />
      <SiteHeader light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[86px]">
        <div className="lg:col-span-7">
          <h1 className="type-hero">
            <Words text="Learn from the people building it." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px] lg:self-end" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body">Short videos of {APP_NAME} at work, from the first reference of the sermon to the last song of worship.</p>
        </div>
      </Reveal>

      <main>
        {CATEGORIES.filter((c) => VIDEOS.some((v) => v.category === c)).map((category) => (
          <Reveal key={category} as="section" className="mx-auto grid max-w-[80rem] gap-10 px-5 py-16 first:pt-24 last:pb-24 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:py-20 lg:first:pt-32 lg:last:pb-32">
            <h2 className="type-display lg:col-span-4">
              <Words text={category} />
            </h2>
            <div className="reveal-cascade grid gap-5 lg:col-span-8" style={{ "--delay": "0.3s" } as CSSProperties}>
              {VIDEOS.filter((v) => v.category === category).map((v) => (
                <Card key={v.url} video={v} />
              ))}
            </div>
          </Reveal>
        ))}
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
