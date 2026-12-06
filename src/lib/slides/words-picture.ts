// Imported words in a font no screen can be sure to have: kept as a picture of
// them too (HtmlLayer.picture), drawn on the computer that imported the deck,
// which has the font. The screens show the picture, so the words look as
// designed everywhere; the editor still has the words, and changing them or
// their size drops the picture (then the nearest font draws them).
// Fonts the deck carries, ones every screen has, and Google's (web-fonts.ts)
// need no picture.
import { fontsNamed, googleCss, wantedFont } from "./web-fonts";

const onGoogle = new Map<string, Promise<boolean>>();

/** Whether Google Fonts has this family (then every screen loads it). */
function googleHas(family: string): Promise<boolean> {
  const base = wantedFont(family).base;
  if (!onGoogle.has(base)) {
    onGoogle.set(
      base,
      fetch(googleCss(base))
        .then((r) => r.ok)
        // Offline: can't tell, so a picture (it shows right either way).
        .catch(() => false),
    );
  }
  return onGoogle.get(base)!;
}

/** Whether this computer has the font: words in it measure differently from the fallbacks alone. */
function installed(family: string): boolean {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return false;
  const sample = "AaBbMmWwIil1 0Oo@#";
  return ["monospace", "serif"].some((fallback) => {
    ctx.font = `40px ${fallback}`;
    const plain = ctx.measureText(sample).width;
    ctx.font = `40px "${family.replace(/"/g, "")}", ${fallback}`;
    return ctx.measureText(sample).width !== plain;
  });
}

/** The fonts in this drawing that need a picture: not the deck's, not common, not Google's, and here to draw with. */
export async function fontsNeedingPicture(html: string, own: Set<string>): Promise<string[]> {
  const out: string[] = [];
  for (const family of fontsNamed([html], own)) {
    if (!installed(family)) continue;
    if (!(await googleHas(family))) out.push(family);
  }
  return out;
}

/** A drawing (self-contained html at w×h) as a PNG, `k` times its size. Null when the browser won't. */
export async function wordsPicture(html: string, w: number, h: number, k = 2): Promise<Blob | null> {
  try {
    const doc = new DOMParser().parseFromString(`<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${w}px;height:${h}px;overflow:visible">${html}</div>`, "text/html");
    const xhtml = new XMLSerializer().serializeToString(doc.body.firstElementChild!);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${xhtml}</foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    // Throws when the browser counts it as foreign (Safari): then no picture.
    return await new Promise((resolve) => c.toBlob((b) => resolve(b), "image/png"));
  } catch {
    return null;
  }
}
