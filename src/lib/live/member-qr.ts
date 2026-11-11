import type { DisplayTheme } from "@/lib/display/theme";

// The words on the screens with the church's QR code for its members: the
// invitation in two lines, a small line under it, then the code.

/** The invitation, large, on two lines. */
export const QR_HEADING = "Take more\nfrom every sermon";
/** The small line between the invitation and the code. */
export const QR_CAPTION = "Sign up on ReedArk";

/**
 * The picture behind it: "Forest road" from the shared backgrounds every
 * church can pick in Design (the backgrounds table, added on the admin site).
 */
const QR_BACKGROUND = `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? ""}/image/upload/f_auto,q_auto,w_1920,c_limit/scriptures/backgrounds/shared/lw5pdt3fvpp3epsaxmqm`;

/**
 * The QR slide's look: the church's own font, over the forest road, darkened
 * a little so the white words and the code stand clear of it.
 */
export function qrTheme(base: DisplayTheme): DisplayTheme {
  return { ...base, preset: "custom", background: { type: "image", url: QR_BACKGROUND }, dim: 0.35, textColor: "#ffffff", align: "center", position: "middle", shadow: true, uppercase: false, scale: 1 };
}
