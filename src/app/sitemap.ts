import type { MetadataRoute } from "next";
import { listPosts } from "@/lib/blog-posts";
import { LEGAL, SITE_URL } from "@/lib/brand";
import { SOLUTION_PAGES } from "@/lib/solution-pages";

// The public pages. Only the legal pages carry a date (LEGAL.updated): a
// date that changes on every visit, as "now" did, teaches search engines to
// ignore the dates altogether. Sign up and log in are left out: account
// pages carry noindex.
// Read again every five minutes, as llms.txt is: a post published on the admin site is in it
// without a new deploy (it was built once, and the six posts of 2026-12-20 stayed out of it).
export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const legal = new Date(LEGAL.updated);
  // The blog and its posts, once there's a post to read.
  const posts = await listPosts();
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/features`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/your-companion`, changeFrequency: "monthly", priority: 0.8 },
    // Written for what churches search for (components/landing/solution-page.tsx).
    ...SOLUTION_PAGES.map((p) => ({ url: `${SITE_URL}${p.href}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/videos`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/about`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${SITE_URL}/contact`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/terms`, lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
    ...(posts.length ? [{ url: `${SITE_URL}/blog`, changeFrequency: "weekly" as const, priority: 0.7 }] : []),
    ...posts.map((p) => ({ url: `${SITE_URL}/blog/${p.slug}`, lastModified: new Date(p.updated), changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
