import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk frequently asked questions.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "FAQ",
    title: "Frequently asked questions.",
    line: "How ReedArk works on a Sunday, from the first reference to the last song.",
  });
}
