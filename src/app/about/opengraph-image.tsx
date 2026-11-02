import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "About ReedArk, church presentation software built for the media desk.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "About",
    title: "About ReedArk.",
    line: "Church presentation software that listens, built for the people at the media desk.",
  });
}
