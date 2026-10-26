import type { Metadata } from "next";
import { APP_NAME, SITE_URL } from "./brand";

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
    twitter: { card: "summary_large_image", title: full, description },
    // Out of results, but its links still followed (sign in, say).
    ...(index ? {} : { robots: { index: false, follow: true } }),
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
 * schema.org data in the page. Only this site's own fixed objects go in, and
 * "<" is escaped so the text can never close the script tag.
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
