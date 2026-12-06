// Fonts an imported PowerPoint names but doesn't carry (canvas.ts DeckFont
// holds the ones it does). The computer it was designed or imported on has
// them installed, so the editor shows the slide right; a screen without them
// drew another font, wider or narrower, and the words wrapped differently,
// moved and were cut off (Hope Nation, 2026-12-06: the text retyped by hand).
// Most such fonts are Google's (Montserrat, Bebas Neue, Poppins…), so they're
// loaded from Google Fonts on every screen and in the editor alike: the same
// letters everywhere. One Google doesn't have stays as it was.
//
// A family named with its weight ("Montserrat ExtraBold") is Google's family
// at that weight, under the name the slide uses.

/** Weights PowerPoint puts in a family's name, and the number each is. */
const WEIGHT_WORDS: [RegExp, number][] = [
  [/\s+(?:thin|hairline)$/i, 100],
  [/\s+(?:extra|ultra)[\s-]?light$/i, 200],
  [/\s+light$/i, 300],
  [/\s+(?:regular|normal|book)$/i, 400],
  [/\s+medium$/i, 500],
  [/\s+(?:semi|demi)[\s-]?bold$/i, 600],
  [/\s+bold$/i, 700],
  [/\s+(?:extra|ultra)[\s-]?bold$/i, 800],
  [/\s+(?:black|heavy)$/i, 900],
];

/** Not looked for: generic names, and fonts every screen has or that already stand in (clean-html.ts). */
const SKIP = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|inherit|initial|calibri(?: light)?|cambria(?: math)?|arial(?: black| narrow)?|helvetica(?: neue)?|times(?: new roman)?|courier(?: new)?|carlito|caladea|arimo|tinos|cousine|liberation .*|segoe ui.*|tahoma|verdana|georgia|trebuchet ms|wingdings.*|symbol|webdings|mt extra|.*\bsymbol)$/i;

export interface WantedFont {
  /** The name the slide uses. */
  family: string;
  /** Google's family. */
  base: string;
  /** The weight its name says, if it says one. */
  weight?: number;
  italic: boolean;
}

/** What a family name the slide uses asks for. */
export function wantedFont(family: string): WantedFont {
  let base = family.trim();
  let italic = false;
  if (/\s+italic$/i.test(base)) {
    italic = true;
    base = base.replace(/\s+italic$/i, "");
  }
  let weight: number | undefined;
  // "Extra Bold" before "Bold": the longer ending first.
  for (const [re, w] of [...WEIGHT_WORDS].sort((a, b) => b[0].source.length - a[0].source.length)) {
    if (re.test(base)) {
      weight = w;
      base = base.replace(re, "");
      break;
    }
  }
  return { family: family.trim(), base: base.trim(), weight, italic };
}

/**
 * The fonts the imported drawings name first in their font lists, that aren't
 * the deck's own (`own`) and aren't ones every screen has.
 */
export function fontsNamed(htmls: string[], own: Set<string>): string[] {
  const found = new Set<string>();
  for (const html of htmls) {
    for (const m of html.replace(/&quot;/g, "'").matchAll(/font-family\s*:\s*([^;"]+?)(?:;|"|$)/gi)) {
      const first = m[1].split(",")[0]?.replace(/["']/g, "").trim();
      if (first && !own.has(first) && !SKIP.test(first) && /^[\p{L}\p{N} _-]{2,60}$/u.test(first)) found.add(first);
    }
  }
  return [...found];
}

/** Google Fonts' stylesheet for a family (the older API: it gives what styles exist instead of refusing). */
export const googleCss = (base: string) => `https://fonts.googleapis.com/css?family=${encodeURIComponent(base).replace(/%20/g, "+")}:100,200,300,400,500,600,700,800,900,100i,200i,300i,400i,500i,600i,700i,800i,900i&display=swap`;

export interface Face {
  style: "normal" | "italic";
  weight: number;
  src: string;
  unicodeRange?: string;
}

/** The font files in a Google Fonts stylesheet (only its own addresses). */
export function facesIn(css: string): Face[] {
  const faces: Face[] = [];
  for (const block of css.match(/@font-face\s*\{[^}]*\}/g) ?? []) {
    const url = block.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)\s'"]+)\)/)?.[1];
    if (!url) continue;
    faces.push({
      style: /font-style:\s*italic/.test(block) ? "italic" : "normal",
      weight: Number(block.match(/font-weight:\s*(\d+)/)?.[1] ?? 400),
      src: url,
      unicodeRange: block.match(/unicode-range:\s*([^;]+);/)?.[1]?.trim(),
    });
  }
  return faces;
}

/**
 * The faces to add for a wanted font, under the slide's name for it. A name
 * with a weight in it ("Montserrat ExtraBold") gets that weight's files for
 * any weight asked of it (the slide's own bold on top of an ExtraBold family
 * is still ExtraBold).
 */
export function facesFor(w: WantedFont, faces: Face[]): Face[] {
  if (w.weight === undefined && !w.italic) return faces;
  const style = w.italic ? "italic" : "normal";
  const ofStyle = faces.filter((f) => f.style === style);
  const pool = ofStyle.length ? ofStyle : faces;
  if (!pool.length) return [];
  const want = w.weight ?? 400;
  const nearest = pool.reduce((a, b) => (Math.abs(b.weight - want) < Math.abs(a.weight - want) ? b : a)).weight;
  return pool.filter((f) => f.weight === nearest).map((f) => ({ ...f, style: "normal" as const, weight: 0 }));
}

const tried = new Map<string, Promise<void>>();

/** Loads the fonts named in these drawings from Google Fonts, once per page load; any that fail stay as they were. */
export function loadWebFonts(htmls: string[], own: Set<string>): void {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return;
  for (const family of fontsNamed(htmls, own)) {
    if (tried.has(family)) continue;
    const want = wantedFont(family);
    tried.set(
      family,
      (async () => {
        try {
          const res = await fetch(googleCss(want.base));
          if (!res.ok) return;
          for (const f of facesFor(want, facesIn(await res.text()))) {
            const face = new FontFace(family, `url(${f.src})`, {
              style: f.style,
              // 0: any weight (a family named with its weight).
              weight: f.weight === 0 ? "1 1000" : String(f.weight),
              ...(f.unicodeRange && { unicodeRange: f.unicodeRange }),
            });
            document.fonts.add(face);
            void face.load().catch(() => document.fonts.delete(face));
          }
        } catch {
          // Offline, or not a Google font: as before.
        }
      })(),
    );
  }
}
