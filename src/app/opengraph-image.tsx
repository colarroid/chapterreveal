import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk: AI church presentation software. Bible verses and worship lyrics on screen as they're preached and sung.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "AI church presentation software",
    title: "Every verse and every song, on screen as it's said.",
    line: "Bible verses and worship lyrics on your projector and livestream, as they're preached and sung.",
  });
}
