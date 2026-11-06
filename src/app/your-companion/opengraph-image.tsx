import { shareImage, OG_SIZE } from "@/lib/og-image";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk sermon summaries: your pastor approves, and your members read each sermon on their phones.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Sermon summaries",
    title: "The sermon doesn't end on Sunday.",
    line: "Your pastor approves each summary, and your members read it on their phones all week.",
  });
}
