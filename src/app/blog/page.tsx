import Link from "next/link";
import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

// The blog, laid out after parloa.com/blog in ReedArk's own design system: a
// label, a large serif headline and a line on the right; the latest post,
// featured; topic filters; the rest of the posts in a grid; then a dark close.
//
// No posts yet, so the featured spot and the grid say so. Until the first post
// is published the page stays out of search results (an empty blog reads as a
// thin page) and out of the sitemap; set `index` once POSTS has entries.

interface Post {
  slug: string;
  title: string;
  excerpt: string;
  topic: (typeof TOPICS)[number];
  /** ISO date, e.g. "2026-11-15". */
  date: string;
}

/** What the blog will cover; the filter chips. */
const TOPICS = ["Media desk", "Scripture", "Worship", "Livestream", "Product news"] as const;

const POSTS: Post[] = [];

export const metadata = pageMetadata({
  title: "Blog: guides and news for church media teams",
  description: `Guides for church media teams, from scripture and worship lyrics on screen to livestream production, plus news about ${APP_NAME}.`,
  path: "/blog",
  index: POSTS.length > 0,
});

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default async function BlogPage() {
  const signedIn = !!(await getSessionUser());
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  const [featured, ...rest] = POSTS;
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Blog", path: "/blog" })} />
      <SiteHeader signedIn={signedIn} light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
            Blog and articles
          </p>
          <h1 className="type-hero">
            <Words text="Where the media desk meets Sunday morning." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px] lg:self-end" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body text-muted">Guides, ideas and news for the people who put scripture, lyrics and slides on screen every week.</p>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-16 px-5 pb-28 sm:px-12 sm:space-y-20">
        {/* The latest post, featured. */}
        <Reveal as="section" aria-label="Featured post">
          <div className="reveal-fade grid overflow-hidden rounded-3xl bg-surface ring-1 ring-line lg:grid-cols-2" style={{ "--delay": "0.2s" } as CSSProperties}>
            <div className="relative isolate min-h-[240px] overflow-hidden bg-[#030d07] lg:min-h-[420px]">
              <Haze />
            </div>
            <div className="flex flex-col justify-end gap-6 p-8 sm:p-12">
              {featured ? (
                <>
                  <p className="type-eyebrow text-muted">
                    <time dateTime={featured.date}>{DATE.format(new Date(featured.date))}</time>
                  </p>
                  <h2 className="type-display-sm">{featured.title}</h2>
                  <p className="type-body text-muted">{featured.excerpt}</p>
                  <div>
                    <Link href={`/blog/${featured.slug}`} className={`${button} bg-ink text-bg hover:opacity-90`}>
                      Read more
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="type-eyebrow text-muted">Coming soon</p>
                  <h2 className="type-display-sm">The first posts are on their way.</h2>
                  <p className="type-body text-muted">
                    We&apos;re writing practical guides for church media teams. Until then, see{" "}
                    <Link href="/features" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                      what {APP_NAME} does
                    </Link>{" "}
                    or read the{" "}
                    <Link href="/faq" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                      frequently asked questions
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          </div>
        </Reveal>

        {/* Topics, then every post. */}
        <Reveal as="section" aria-labelledby="all-posts">
          <h2 id="all-posts" className="sr-only">
            All posts
          </h2>
          <div className="reveal-fade flex flex-wrap items-center gap-2" style={{ "--delay": "0.1s" } as CSSProperties}>
            <p className="type-eyebrow mr-3 text-muted">Filter</p>
            {["Show all", ...TOPICS].map((t, i) => (
              <span key={t} className={`${button} ${i === 0 ? "bg-ink text-bg" : "bg-surface text-muted"}`}>
                {t}
              </span>
            ))}
          </div>
          {rest.length > 0 ? (
            <ul className="mt-10 grid gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((p) => (
                <li key={p.slug}>
                  <Link href={`/blog/${p.slug}`} className="group block">
                    <div className="relative isolate aspect-[4/3] overflow-hidden rounded-[10px] bg-[#030d07]">
                      <Haze />
                    </div>
                    <p className="mt-6 type-eyebrow text-muted">{p.topic}</p>
                    <h3 className="mt-3 type-title group-hover:underline">{p.title}</h3>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="reveal-fade mt-10 rounded-3xl border border-dashed border-line px-6 py-16 text-center type-body text-muted" style={{ "--delay": "0.2s" } as CSSProperties}>
              No posts yet. New articles will appear here.
            </p>
          )}
        </Reveal>
      </main>

      {/* The dark close, as on the home page. */}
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
