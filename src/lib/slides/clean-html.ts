import DOMPurify from "dompurify";
import { doing } from "@/lib/live/stalls";
import { isOwnMedia } from "@/lib/display/theme";

// An imported element's drawing (canvas.ts HtmlLayer), made safe to show:
// it came from a file anyone could have made. Kept: its boxes, text, styles
// and vector shapes. Taken out: scripts and anything that runs, forms,
// frames, links out, and any picture or style address that isn't this app's
// own storage (a page could otherwise call out to anywhere). Run in the
// browser only, where it's shown; the result is kept per drawing.

const done = new Map<string, string>();
/** Enough for several long presentations: past it, the oldest go (all at once, a long one was cleaned again on every slide). */
const MAX_KEPT = 3000;

/** Keeps an address only if it's this app's own picture, or a reference within the drawing (#id). */
const ownOrLocal = (v: string) => v.startsWith("#") || isOwnMedia(v);

/**
 * Free fonts drawn to the same widths as Microsoft's (OFL, kept in
 * public/fonts/metric, declared in app/globals.css): a deck that names
 * Calibri but didn't bring it still breaks its lines where PowerPoint did.
 * A computer that has the real font uses it; the look-alike only stands in.
 */
const LOOK_ALIKES: Record<string, string> = {
  calibri: "Carlito",
  "calibri light": "Carlito",
  cambria: "Caladea",
  arial: "Arimo",
  helvetica: "Arimo",
  "helvetica neue": "Arimo",
  "liberation sans": "Arimo",
  "times new roman": "Tinos",
  times: "Tinos",
  "courier new": "Cousine",
  courier: "Cousine",
};

/** A style whose font lists have each Microsoft font's look-alike right after it. */
export function withLookAlikes(style: string): string {
  return style.replace(/font-family\s*:\s*([^;]+)/gi, (whole, list: string) => {
    const families = list.split(",").map((f) => f.trim()).filter(Boolean);
    const names = families.map((f) => f.replace(/^(&quot;|["'])|(&quot;|["'])$/g, "").trim().toLowerCase());
    const out: string[] = [];
    families.forEach((f, i) => {
      out.push(f);
      const alt = LOOK_ALIKES[names[i]];
      if (alt && !names.includes(alt.toLowerCase()) && !out.includes(`'${alt}'`)) out.push(`'${alt}'`);
    });
    return out.length === families.length ? whole : `font-family: ${out.join(", ")}`;
  });
}

/** A style with every url(…) that isn't this app's own (or local) taken out. */
function cleanStyle(style: string): string {
  return withLookAlikes(style)
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (whole, _q, url: string) => (ownOrLocal(url.trim()) ? whole : "none"))
    .replace(/expression\s*\(/gi, "")
    .replace(/position\s*:\s*fixed/gi, "position:absolute")
    .replace(/cursor\s*:[^;]+;?/gi, "");
}

let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook("uponSanitizeAttribute", (_node, data) => {
    const name = data.attrName.toLowerCase();
    if (name === "style") data.attrValue = cleanStyle(data.attrValue);
    else if (name === "src" || name === "href" || name === "xlink:href") {
      if (!ownOrLocal(data.attrValue.trim())) data.keepAttr = false;
    }
  });
}

export function cleanHtml(html: string): string {
  const kept = done.get(html);
  if (kept !== undefined) return kept;
  hook();
  // Named, should it ever freeze the console (lib/live/stalls.ts).
  const cleaned = doing("slide drawing");
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    FORBID_TAGS: ["style", "script", "iframe", "frame", "object", "embed", "form", "input", "button", "textarea", "select", "link", "meta", "base", "foreignObject", "audio", "video", "source"],
    FORBID_ATTR: ["tabindex", "role", "action", "formaction", "srcset", "ping", "target", "contenteditable"],
    ALLOW_DATA_ATTR: true,
  });
  cleaned();
  if (done.size >= MAX_KEPT) done.delete(done.keys().next().value!);
  done.set(html, clean);
  return clean;
}
