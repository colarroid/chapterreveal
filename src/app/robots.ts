import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/brand";

// Search engines may read the public pages; the church console, settings,
// projector output and account steps are private and stay out of results.
// The password pages aren't blocked here: they carry "noindex", which a
// crawler can only see if it's allowed to fetch them.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/scriptures", "/dashboard", "/songs", "/slides", "/history", "/sermons", "/members", "/my-church", "/member-sign-in", "/c/", "/settings", "/onboarding", "/screen/", "/api/", "/auth/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
