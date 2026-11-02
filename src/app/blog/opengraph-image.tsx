import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "The ReedArk blog: guides and news for church media teams.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Blog and articles",
    title: "Improving worship experience with AI.",
    line: "Guides, ideas and news for church media teams.",
  });
}
