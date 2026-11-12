import type { Metadata } from "next";
import { APP_NAME, LEGAL, SITE_URL, SOCIAL } from "./brand";

// Search engines and link previews for the public pages: each page's own
// title and description, carried into its share card (without this every
// page shared the home page's), plus schema.org data helpers.

export function pageMetadata({ title, description, path, index = true }: { title: string; description: string; path: string; index?: boolean }): Metadata {
  const full = `${title} · ${APP_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: APP_NAME, url: path, title: full, description, locale: "en_NG" },
    twitter: { card: "summary_large_image", site: "@Reedarkhq", title: full, description },
    // Out of results, but its links still followed (sign in, say).
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}

/**
 * ReedArk as an organisation, for the pages about the company (About,
 * Contact): the same @id as the home page's, with its official profiles.
 */
export function organization() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: APP_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/brand/app-icon-512.png`,
    email: LEGAL.contactEmail,
    sameAs: SOCIAL.map((s) => s.url),
  };
}

/** Home > this page, for the path shown under a search result. */
export function breadcrumbs(...items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...items].map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${SITE_URL}${it.path === "/" ? "" : it.path}`,
    })),
  };
}

/**
 * A blog post or guide, for its own page (/blog/<slug>): headline, dates and
 * description as the page shows them, written and published by ReedArk.
 * Search engines want an image of the post too, so pass its cover.
 */
export function article({
  slug,
  title,
  excerpt,
  date,
  updated,
  image,
  topic,
  words,
  minutes,
  sections,
}: {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  updated?: string;
  image: string;
  /** What it's about ("Scripture"), its word count, reading time and main headings. */
  topic?: string;
  words?: number;
  minutes?: number;
  sections?: string[];
}) {
  const url = `${SITE_URL}/blog/${slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    url,
    headline: title.slice(0, 110),
    description: excerpt,
    image: image.startsWith("http") ? image : `${SITE_URL}${image}`,
    datePublished: date,
    dateModified: updated ?? date,
    inLanguage: "en",
    ...(topic ? { articleSection: topic } : {}),
    ...(words ? { wordCount: words } : {}),
    ...(minutes ? { timeRequired: `PT${minutes}M` } : {}),
    ...(sections?.length ? { about: sections.slice(0, 12).map((name) => ({ "@type": "Thing", name })) } : {}),
    isPartOf: { "@type": "Blog", "@id": `${SITE_URL}/blog#blog`, name: `${APP_NAME} blog`, url: `${SITE_URL}/blog` },
    author: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: APP_NAME, url: SITE_URL },
    publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: APP_NAME, url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/app-icon-512.png` } },
  };
}

/** A post's own questions and answers (its "Frequently asked questions" section). */
export function faqPage(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: q.answer } })),
  };
}

/** The blog itself, with its posts newest first, for /blog. */
export function blogListing(posts: { slug: string; title: string; excerpt: string; date: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${SITE_URL}/blog#blog`,
    name: `${APP_NAME} blog`,
    description: "Guides and news for church media teams.",
    url: `${SITE_URL}/blog`,
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
    blogPost: posts.slice(0, 50).map((p) => ({ "@type": "BlogPosting", headline: p.title.slice(0, 110), description: p.excerpt, url: `${SITE_URL}/blog/${p.slug}`, datePublished: p.date })),
  };
}

/**
 * schema.org data in the page. Only this site's own fixed objects go in, and
 * "<" is escaped so the text can never close the script tag.
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
