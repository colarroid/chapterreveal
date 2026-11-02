import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk demo videos.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Demo videos",
    title: "Learn from the people building it.",
    line: "Short videos of ReedArk at work, from the sermon's first reference to the last song.",
  });
}
