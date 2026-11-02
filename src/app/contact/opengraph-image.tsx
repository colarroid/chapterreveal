import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "Contact the ReedArk team.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Contact",
    title: "We want to hear from you.",
    line: "Questions, a demo for your media team, or help with your account.",
  });
}
