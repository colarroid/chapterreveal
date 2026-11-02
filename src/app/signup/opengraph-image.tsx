import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "Set up your church on ReedArk.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Free to start, no card",
    title: "Set up your church on ReedArk.",
    line: "Bible verses and worship lyrics on your projector and livestream, as they're preached and sung.",
  });
}
