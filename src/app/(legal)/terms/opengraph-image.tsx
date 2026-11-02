import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk Terms of Use.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Legal",
    title: "Terms of Use.",
    line: "The agreement between your church and ReedArk.",
  });
}
