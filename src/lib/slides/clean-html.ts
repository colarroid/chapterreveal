import DOMPurify from "dompurify";
import { isOwnMedia } from "@/lib/display/theme";

// An imported element's drawing (canvas.ts HtmlLayer), made safe to show:
// it came from a file anyone could have made. Kept: its boxes, text, styles
// and vector shapes. Taken out: scripts and anything that runs, forms,
// frames, links out, and any picture or style address that isn't this app's
// own storage (a page could otherwise call out to anywhere). Run in the
// browser only, where it's shown; the result is kept per drawing.

const done = new Map<string, string>();
const MAX_KEPT = 500;

/** Keeps an address only if it's this app's own picture, or a reference within the drawing (#id). */
const ownOrLocal = (v: string) => v.startsWith("#") || isOwnMedia(v);

/** A style with every url(…) that isn't this app's own (or local) taken out. */
function cleanStyle(style: string): string {
  return style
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
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    FORBID_TAGS: ["style", "script", "iframe", "frame", "object", "embed", "form", "input", "button", "textarea", "select", "link", "meta", "base", "foreignObject", "audio", "video", "source"],
    FORBID_ATTR: ["tabindex", "role", "action", "formaction", "srcset", "ping", "target", "contenteditable"],
    ALLOW_DATA_ATTR: true,
  });
  if (done.size > MAX_KEPT) done.clear();
  done.set(html, clean);
  return clean;
}
