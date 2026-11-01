import type { MetadataRoute } from "next";
import { LEGAL, SITE_URL } from "@/lib/brand";

// The public pages. Only the legal pages carry a date (LEGAL.updated): a
// date that changes on every visit, as "now" did, teaches search engines to
// ignore the dates altogether.
export default function sitemap(): MetadataRoute.Sitemap {
  const legal = new Date(LEGAL.updated);
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/features`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/signup`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/contact`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/terms`, lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
  ];
}
