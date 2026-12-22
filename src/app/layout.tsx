import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Cinzel, DM_Serif_Display, Geist, Geist_Mono, Great_Vibes, Montserrat, Noto_Serif, Noto_Serif_Hebrew, Playfair_Display, Source_Serif_4 } from "next/font/google";
import localFont from "next/font/local";
import { Analytics } from "@/components/analytics";
import { ConfirmHost } from "@/components/confirm";
import { OfflineSupport } from "@/components/offline";
import { compatScript } from "@/lib/compat-script";
import { LOCKED_THEME, themeScript } from "@/lib/theme-script";
import { APP_NAME, SITE_DESCRIPTION, SITE_KEYWORDS, SITE_TITLE, SITE_URL } from "@/lib/brand";
import "./globals.css";

// The UI face follows terms.so, which uses ABC Diatype (Dinamo, commercial).
// Geist is the closest open grotesk. With a Diatype licence, drop the woff2
// files in src/app/fonts/ and swap this for:
//   const ui = localFont({ variable: "--font-ui", src: [
//     { path: "./fonts/ABCDiatype-Regular.woff2", weight: "400" },
//     { path: "./fonts/ABCDiatype-Medium.woff2", weight: "500" },
//     { path: "./fonts/ABCDiatype-Bold.woff2", weight: "700" },
//   ] });
// (import localFont from "next/font/local")
const ui = Geist({ variable: "--font-ui", subsets: ["latin"] });
// Only small labels here and there use it, so pages without one never fetch it.
const mono = Geist_Mono({ variable: "--font-mono-face", subsets: ["latin"], preload: false });
// Headlines: Season Serif (Displaay, licensed), as on parloa.com. Variable,
// so the public site's 440 weight is exact.
const serif = localFont({ variable: "--font-serif-face", src: "./fonts/SeasonSerif.woff2", weight: "300 900", display: "swap" });
// Projector theme fonts (src/lib/display/theme.ts). Not preloaded: only the
// output screens and the theme editor use them. The Serif theme stays Source
// Serif, so churches' screens didn't change with the website's headlines.
const sourceSerif = Source_Serif_4({ variable: "--font-source-serif-face", subsets: ["latin"], axes: ["opsz"], preload: false });
// Inter, the screens' own face (src/app/fonts): ExtraBold for the words, Bold
// for everything else on the slide (the reference, verse numbers, credits).
const inter = localFont({
  variable: "--font-inter-face",
  src: [
    { path: "./fonts/inter.18pt-bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/inter.24pt-extrabold.woff2", weight: "800", style: "normal" },
  ],
  display: "swap",
  preload: false,
});
const bold = Montserrat({ variable: "--font-bold-face", subsets: ["latin", "latin-ext"], weight: ["700", "800", "900"], preload: false });
const elegant = Playfair_Display({ variable: "--font-elegant-face", subsets: ["latin", "latin-ext"], weight: ["500", "600"], preload: false });
// The Neon lyrics style's tall display face (Design → Song Lyrics → Text).
const neon = Bebas_Neue({ variable: "--font-neon-face", subsets: ["latin", "latin-ext"], weight: "400", preload: false });
// Faces for designed slides and templates (Slides → Templates): engraved capitals,
// a script for short accents, and a bold display serif. Not preloaded.
const classic = Cinzel({ variable: "--font-classic-face", subsets: ["latin", "latin-ext"], weight: ["500", "700"], preload: false });
const script = Great_Vibes({ variable: "--font-script-face", subsets: ["latin", "latin-ext"], weight: "400", preload: false });
const display = DM_Serif_Display({ variable: "--font-display-face", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], preload: false });
// Word study slides: Hebrew with its vowel points, and Greek with its accents
// (polytonic, in greek-ext). Not preloaded either.
const hebrew = Noto_Serif_Hebrew({ variable: "--font-hebrew-face", subsets: ["hebrew"], weight: ["500"], preload: false });
const greek = Noto_Serif({ variable: "--font-greek-face", subsets: ["greek", "greek-ext"], weight: ["500"], preload: false });

// Search engines and link previews. Pages add their own title (and
// description where it matters); each page draws its own share card in its
// opengraph-image.tsx (src/lib/og-image.tsx).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${APP_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: APP_NAME,
  keywords: SITE_KEYWORDS,
  category: "religion",
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    url: "/",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_NG",
  },
  twitter: { card: "summary_large_image", site: "@Reedarkhq", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor:
    LOCKED_THEME === "light"
      ? "#ffffff"
      : LOCKED_THEME === "dark"
        ? "#121212"
        : [
            { media: "(prefers-color-scheme: light)", color: "#ffffff" },
            { media: "(prefers-color-scheme: dark)", color: "#121212" },
          ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The theme script sets data-theme before React hydrates.
    // A locked theme is in the HTML itself, so it holds even before scripts run.
    <html lang="en" data-theme={LOCKED_THEME ?? undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Tells people on browsers too old for the app what to use instead. */}
        <script dangerouslySetInnerHTML={{ __html: compatScript }} />
      </head>
      <body className={`${ui.variable} ${mono.variable} ${serif.variable} ${sourceSerif.variable} ${inter.variable} ${bold.variable} ${elegant.variable} ${neon.variable} ${classic.variable} ${script.variable} ${display.variable} ${hebrew.variable} ${greek.variable} antialiased`}>
        {children}
        <ConfirmHost />
        <Analytics />
        <OfflineSupport />
      </body>
    </html>
  );
}
