import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk Privacy Policy.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Legal",
    title: "Privacy Policy.",
    line: "What personal data ReedArk collects, why, and the choices you have.",
  });
}
