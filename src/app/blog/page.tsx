import Link from "next/link";
import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { BlogArchive } from "@/components/landing/blog-archive";
import { PostCover } from "@/components/landing/post-card";
import { listPosts } from "@/lib/blog-posts";
import { APP_NAME } from "@/lib/brand";
import { blogListing, breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

// The blog, laid out after parloa.com/blog in ReedArk's own design system: a
// label, a large serif headline and a line on the right; the latest post,
// featured; topic filters; the rest of the posts in a grid; then a dark close.
//
// Posts are written on the admin site (blog_posts, migration 0075). With none
// published, the featured spot and the grid say so, and the page stays out of
// search results (an empty blog reads as a thin page) and out of the sitemap.

export async function generateMetadata() {
  const posts = await listPosts();
  const meta = pageMetadata({
    title: "Blog: guides and news for church media teams",
    description: `Guides for church media teams, from scripture and worship lyrics on screen to livestream production, plus news about ${APP_NAME}.`,
    path: "/blog",
    index: posts.length > 0,
  });
  // Feed readers find the feed from here.
  return { ...meta, alternates: { ...meta.alternates, types: { "application/rss+xml": "/blog/feed.xml" } } };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default async function BlogPage() {
  const POSTS = await listPosts();
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  const featured = POSTS[0];
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Blog", path: "/blog" })} />
      {POSTS.length > 0 && <JsonLd data={blogListing(POSTS)} />}
      <SiteHeader light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade mb-8 type-eyebrow lg:mb-6">Blog &amp; articles</p>
          <h1 className="type-hero">
            <Words text="Improving worship experience with AI." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px] lg:self-end" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body text-muted">Guides, ideas and news for the people who put scripture, lyrics and slides on screen every week.</p>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-8 px-5 pb-28 sm:px-12 lg:space-y-10">
        {/* The latest post, featured, as on parloa.com/blog: one grey panel;
            the date at the top left, a large serif title, the excerpt and
            Read more at the foot; on the right a square cover with the
            post's cover words centred on brand green. */}
        <Reveal as="section" aria-label="Featured post">
          <div className="reveal-fade grid gap-6 rounded-[10px] bg-surface p-4 md:grid-cols-2 md:items-center md:gap-x-[60px] lg:items-stretch lg:gap-x-[112px] lg:p-6" style={{ "--delay": "0.2s" } as CSSProperties}>
            <div className="flex flex-col justify-between gap-8">
              <div>
                <p className="type-eyebrow text-muted">{featured ? <time dateTime={featured.date}>{DATE.format(new Date(featured.date))}</time> : "Coming soon"}</p>
                <h2 className="mt-6 type-display-sm lg:mt-14 lg:leading-[1.05]">{featured ? featured.title : "The first posts are on their way."}</h2>
              </div>
              <div>
                <p className="type-body text-muted">
                  {featured ? (
                    featured.excerpt
                  ) : (
                    <>
                      We&apos;re writing practical guides for church media teams: scripture and lyrics on screen, livestream production and running a calm media desk. Until then, see{" "}
                      <Link href="/features" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                        what {APP_NAME} does
                      </Link>{" "}
                      or read the{" "}
                      <Link href="/faq" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                        frequently asked questions
                      </Link>
                      .
                    </>
                  )}
                </p>
                <div className="mt-6">
                  {featured ? (
                    <Link href={`/blog/${featured.slug}`} className={`${button} bg-ink text-bg hover:opacity-90`}>
                      Read more
                    </Link>
                  ) : (
                    <Link href="/features" className={`${button} bg-ink text-bg hover:opacity-90`}>
                      See features
                    </Link>
                  )}
                </div>
              </div>
            </div>
            <PostCover words={featured ? featured.cover : "Coming soon"} slug={featured?.slug} tone={featured?.tone} image={featured?.image} className="rounded-[6px] max-md:order-first" />
          </div>
        </Reveal>

        {/* Topics, then every post. */}
        <Reveal as="section" aria-labelledby="all-posts">
          <h2 id="all-posts" className="sr-only">
            All posts
          </h2>
          <div className="reveal-fade" style={{ "--delay": "0.1s" } as CSSProperties}>
            <BlogArchive posts={POSTS} featured={featured?.slug} />
          </div>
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
