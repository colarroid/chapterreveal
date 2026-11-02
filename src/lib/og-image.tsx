import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND_GREEN, MARK_BOX, MARK_PATH, WORD_BOX, WORD_PATHS } from "./brand-logo";

// The share card for links to ReedArk (WhatsApp, Facebook, LinkedIn, X): the
// home page's dark green hero in miniature. The logo at the top; a small mono
// label; the page's serif headline; a line under it; reedark.com at the foot.
// Each public page has an opengraph-image.tsx calling this with its own words.
// Drawn when the site is built, as a PNG well under WhatsApp's 300 KB limit.

export const OG_SIZE = { width: 1200, height: 630 };

const fonts = () =>
  Promise.all(
    ["source-serif-4-display-440.ttf", "geist-300.ttf", "geist-500.ttf", "geist-mono-400.ttf"].map((f) => readFile(join(process.cwd(), "src/lib/og-fonts", f))),
  );

const box = (b: { x: number; y: number; w: number; h: number }) => `${b.x} ${b.y} ${b.w} ${b.h}`;
const svg = (viewBox: string, fill: string, paths: string[]) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><g fill="${fill}">${paths.map((d) => `<path d="${d}"/>`).join("")}</g></svg>`).toString("base64")}`;

export async function shareImage({ eyebrow, title, line }: { eyebrow: string; title: string; line: string }) {
  const [serif, light, medium, mono] = await fonts();
  const logoHeight = 44;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 80px 60px",
          color: "white",
          backgroundColor: "#030d07",
          // The hero's haze: green light drifting in the dark.
          backgroundImage:
            "radial-gradient(circle at 82% 18%, rgba(30,215,96,0.30), transparent 48%), radial-gradient(circle at 8% 92%, rgba(14,138,62,0.38), transparent 55%), linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.35) 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the image, not a page */}
          <img src={svg(box(MARK_BOX), BRAND_GREEN, [MARK_PATH])} height={logoHeight} width={(logoHeight * MARK_BOX.w) / MARK_BOX.h} alt="" />
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the image, not a page */}
          <img src={svg(box(WORD_BOX), "#ffffff", WORD_PATHS)} height={logoHeight} width={(logoHeight * WORD_BOX.w) / WORD_BOX.h} alt="" />
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontFamily: "Geist Mono", fontSize: 22, color: "rgba(255,255,255,0.55)", letterSpacing: "0.02em" }}>{eyebrow}</div>
          <div style={{ fontFamily: "Source Serif 4", fontSize: 78, lineHeight: 1.05, letterSpacing: "-0.01em", marginTop: 26, maxWidth: 960 }}>{title}</div>
          <div style={{ fontFamily: "Geist", fontWeight: 300, fontSize: 28, lineHeight: 1.4, color: "rgba(255,255,255,0.72)", marginTop: 26, maxWidth: 900 }}>{line}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "Geist", fontSize: 24 }}>
          <div style={{ fontWeight: 300, color: "rgba(255,255,255,0.6)" }}>For church media teams</div>
          <div style={{ fontWeight: 500, color: BRAND_GREEN }}>reedark.com</div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Source Serif 4", data: serif, weight: 400, style: "normal" },
        { name: "Geist", data: light, weight: 300, style: "normal" },
        { name: "Geist", data: medium, weight: 500, style: "normal" },
        { name: "Geist Mono", data: mono, weight: 400, style: "normal" },
      ],
    },
  );
}
