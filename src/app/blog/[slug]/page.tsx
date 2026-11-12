import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { faqOf, headingsOf, isBlogImage, Markdown, readingMinutes, sized, wordCount } from "@/lib/blog-markdown";
import { coverGradient } from "@/lib/blog";
import { getPost, listPosts } from "@/lib/blog-posts";
import { APP_NAME } from "@/lib/brand";
import { article, breadcrumbs, faqPage, JsonLd, pageMetadata } from "@/lib/seo";

// One post, laid out after parloa.com's articles in ReedArk's own design
// system: a large serif title on the left with who wrote it, the featured
// image on the right; then a Contents list that stays in view on the left
// while the article runs down a narrow reading column; three more posts at
// the foot, and the dark close.

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "Post not found", robots: { index: false } };
  const meta = pageMetadata({ title: post.title, description: describe(post.excerpt || `${post.title}, from the ${APP_NAME} blog.`), path: `/blog/${post.slug}` });
  // An article, with its dates and topic, for link previews and search. Its
  // picture is drawn by opengraph-image.tsx beside this file (the featured
  // image, or the title on the share card).
  return {
    ...meta,
    alternates: { ...meta.alternates, types: { "application/rss+xml": "/blog/feed.xml" } },
    openGraph: { ...meta.openGraph, type: "article", publishedTime: post.date, modifiedTime: post.updated, section: post.topic, authors: [APP_NAME] },
  };
}

/** A search result shows about 160 characters: the summary, cut at a word when it's longer. */
function describe(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= 160) return t;
  const cut = t.slice(0, 158);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 100)).replace(/[,;:.\s]+$/, "")}…`;
}

/** A post's cover without a picture: its cover words in the serif on brand green. */
function Cover({ words, slug, image, className = "" }: { words: string; slug: string; image: string | null; className?: string }) {
  if (isBlogImage(image)) {
    return (
      <div className={`relative aspect-square overflow-hidden rounded-[6px] bg-surface ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the post's own picture, sized by its storage */}
        <img src={sized(image, 1000)} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-[6px] p-10 text-center ${className}`}
      style={{ background: coverGradient(slug) }}
    >
      <p className="max-w-[18ch] font-serif text-[clamp(24px,3vw,44px)] leading-[1.15] text-white">{words}</p>
    </div>
  );
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [post, all] = await Promise.all([getPost(slug), listPosts()]);
  if (!post) notFound();
  const contents = headingsOf(post.body);
  const questions = faqOf(post.body);
  // Three more to read: the same topic first, then the newest.
  const others = all.filter((p) => p.slug !== post.slug);
  const related = [...others.filter((p) => p.topic === post.topic), ...others.filter((p) => p.topic !== post.topic)].slice(0, 3);
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";

  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` })} />
      <JsonLd
        data={article({
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          date: post.date,
          updated: post.updated,
          image: isBlogImage(post.image) ? sized(post.image, 1200) : `/blog/${post.slug}/opengraph-image`,
          topic: post.topic,
          words: wordCount(post.body),
          minutes: readingMinutes(post.body),
          sections: contents.map((h) => h.text),
        })}
      />
      {questions.length > 0 && <JsonLd data={faqPage(questions)} />}
      <SiteHeader light />

      {/* The title and who wrote it; the featured image beside it. */}
      <Reveal as="header" className="mx-auto grid max-w-[80rem] gap-10 px-5 pt-32 pb-14 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[190px] lg:pb-20">
        <div className="flex flex-col lg:col-span-7">
          <p className="type-eyebrow text-muted">
            {post.topic} · <time dateTime={post.date}>{DATE.format(new Date(post.date))}</time> · {readingMinutes(post.body)} min read
          </p>
          <h1 className="mt-8 type-display">{post.title}</h1>
          {post.excerpt && <p className="mt-6 max-w-[52ch] type-body text-muted">{post.excerpt}</p>}
          <div className="reveal-fade mt-10 flex items-center gap-3.5 lg:mt-auto lg:pt-10" style={{ "--delay": "0.3s" } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the brand's own mark */}
            <img src="/brand/logo-icon.svg" alt="" width={40} height={40} className="h-10 w-10 rounded-full bg-surface p-2" />
            <div>
              <p className="text-[14px] leading-tight">The {APP_NAME} team</p>
              <p className="mt-1 text-[12px] leading-tight font-light text-muted">Church presentation software</p>
            </div>
          </div>
        </div>
        <div className="reveal-fade lg:col-span-4 lg:col-start-9" style={{ "--delay": "0.2s" } as CSSProperties}>
          <Cover words={post.cover} slug={post.slug} image={post.image} />
        </div>
      </Reveal>

      {/* Contents on the left, staying in view; the article on the right. */}
      <div className="mx-auto grid max-w-[80rem] gap-10 border-t border-line px-5 pt-12 pb-24 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-16 lg:pb-32">
        <aside className="lg:col-span-3">
          {contents.length > 1 && (
            <nav aria-label="Contents" className="lg:sticky lg:top-28">
              <p className="type-eyebrow text-muted">Contents</p>
              <ul className="mt-6 space-y-3.5">
                {contents.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="type-small text-muted transition-colors hover:text-ink">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </aside>
        <article className="min-w-0 lg:col-span-6 lg:col-start-6">
          <nav aria-label="Breadcrumb" className="type-eyebrow mb-10 flex flex-wrap gap-2 text-muted">
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
            <span aria-hidden>/</span>
            <Link href="/blog" className="hover:text-ink">
              Blog
            </Link>
            <span aria-hidden>/</span>
            <span>Article</span>
          </nav>
          <Markdown text={post.body} />
        </article>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="more" className="mx-auto max-w-[80rem] border-t border-line px-5 py-20 sm:px-12 lg:py-28">
          <h2 id="more" className="type-display-sm">
            Keep reading
          </h2>
          <ul className="mt-12 grid gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <li key={p.slug}>
                <Link href={`/blog/${p.slug}`} className="group block">
                  <Cover words={p.cover} slug={p.slug} image={p.image} />
                  <p className="mt-6 type-eyebrow text-muted">{p.topic}</p>
                  <h3 className="mt-3 type-title group-hover:underline">{p.title}</h3>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The dark close, as on the home page. */}
      <section className="relative isolate overflow-hidden bg-[#030d07] py-24 text-white sm:py-32">
        <Haze />
        <Reveal className="relative mx-auto grid max-w-[80rem] gap-10 px-5 sm:px-12 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-7">Ready for Sunday?</h2>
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
