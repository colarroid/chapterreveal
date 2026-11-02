import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk features: automatic scripture, lyrics that follow the singing, slides and livestream outputs.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Features",
    title: "Everything it does, for every service.",
    line: "Scripture, worship lyrics, slides and every screen, from one console in the browser.",
  });
}
