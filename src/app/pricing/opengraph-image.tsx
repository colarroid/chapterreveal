import { shareImage, OG_SIZE } from "@/lib/og-image";
import { DEFAULT_PRICE, formatPrice, FREE_SERVICE_HOURS } from "@/lib/plans";

// This page's share card (src/lib/og-image.tsx).
export const alt = "ReedArk pricing: every feature on every plan, free to start.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    eyebrow: "Pricing",
    title: "Every feature, on every plan.",
    line: `Start free with ${FREE_SERVICE_HOURS} hours of service time. Pro is unlimited, from ${formatPrice(DEFAULT_PRICE.monthly, "USD")} a month.`,
  });
}
