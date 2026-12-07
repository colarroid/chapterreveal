// A PDF read here in the browser with pdf.js (Mozilla's open-source PDF
// reader, the one Firefox uses): each page drawn to a picture, so it goes
// up one page at a time. No whole-file upload, so no Cloudinary per-file
// limit on the PDF itself. Loaded only when a PDF is imported.

/** The longest side of a page's picture, in pixels (what the screens show). */
export const PDF_PAGE_PX = 1920;

export interface PdfPage {
  /** The page as a JPEG. */
  picture: Blob;
  width: number;
  height: number;
}

/** The scale that makes a page's longest side `px` pixels. */
export function pageScale(width: number, height: number, px = PDF_PAGE_PX): number {
  return px / Math.max(width, height, 1);
}

/**
 * The PDF's pages as pictures, one at a time (each handed to `page` before
 * the next is drawn, so a long PDF doesn't sit in memory). Throws when
 * pdf.js can't open it (a password, a damaged file): the caller sends it
 * up as it is instead. Returns how many pages it has.
 */
export async function readPdfPages(
  bytes: Uint8Array,
  { max, page, opened }: { max: number; page: (p: PdfPage, index: number, of: number) => Promise<void>; opened?: (pages: number) => void },
): Promise<number> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc ||= new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  // Its helper files (fonts a PDF names but doesn't carry, character maps,
  // picture decoders) from the published package, same version.
  const files = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/`;
  const task = pdfjs.getDocument({ data: bytes, standardFontDataUrl: `${files}standard_fonts/`, cMapUrl: `${files}cmaps/`, iccUrl: `${files}iccs/`, wasmUrl: `${files}wasm/` });
  const doc = await task.promise;
  try {
    const of = Math.min(doc.numPages, max);
    opened?.(doc.numPages);
    for (let i = 0; i < of; i++) {
      const p = await doc.getPage(i + 1);
      const base = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: pageScale(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas");
      // White behind the page, as a PDF reader shows it (a JPEG has no see-through).
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await p.render({ canvas, canvasContext: ctx, viewport }).promise;
      p.cleanup();
      const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      canvas.width = canvas.height = 0;
      if (!picture) throw new Error("Couldn't draw the page");
      await page({ picture, width: base.width, height: base.height }, i, of);
    }
    return doc.numPages;
  } finally {
    void task.destroy();
  }
}
