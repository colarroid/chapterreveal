import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk sermon summaries: the pastor approves, and members read each sermon on their phones.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Introducing Companion",
    title: "Every sermon, in one place for your members.",
    line: "The pastor approves each summary, and members read it on their phones all week.",
  });
}
