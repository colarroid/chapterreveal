import { unzipSync, type Unzipped } from "fflate";
import type { PptxFiles } from "@aiden0z/pptx-renderer";

// A PowerPoint file opened once, for everything that reads it (pptx-import.ts,
// the slide renderer, pptx.ts). It used to be opened three times on the page,
// a second of freezing for a 17 MB file (measured 2026-12-22); this runs in
// the worker (lib/workers), so it imports nothing but the unzipping.

/** How much one file may hold: the renderer's own limits (RECOMMENDED_ZIP_LIMITS), checked before anything is opened. */
export const ZIP_LIMITS = { entries: 4000, entryBytes: 32 << 20, totalBytes: 256 << 20, mediaBytes: 192 << 20 };

/** Everything in the file. Throws when it can't be read, or holds more than it may. */
export function unzipPptx(bytes: Uint8Array): Unzipped {
  let entries = 0;
  let total = 0;
  let media = 0;
  return unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (name.endsWith("/")) return false;
      total += originalSize;
      if (name.startsWith("ppt/media/")) media += originalSize;
      if (++entries > ZIP_LIMITS.entries || originalSize > ZIP_LIMITS.entryBytes || total > ZIP_LIMITS.totalBytes || media > ZIP_LIMITS.mediaBytes) throw new Error("The presentation holds too much to open");
      return true;
    },
  });
}

const readable = (path: string) =>
  path
    .split("/")
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .join("/");

/** The file's parts, sorted as the renderer's own parseZip sorts them (pptx-zip.test.ts holds the two together). */
export function pptxFiles(zip: Unzipped): PptxFiles {
  const files = {
    contentTypes: "",
    presentation: "",
    presentationRels: "",
    slides: new Map<string, string>(),
    slideRels: new Map<string, string>(),
    slideLayouts: new Map<string, string>(),
    slideLayoutRels: new Map<string, string>(),
    slideMasters: new Map<string, string>(),
    slideMasterRels: new Map<string, string>(),
    themes: new Map<string, string>(),
    themeOverrides: new Map<string, string>(),
    media: new Map<string, Uint8Array>(),
    fonts: new Map<string, Uint8Array>(),
    charts: new Map<string, string>(),
    chartRels: new Map<string, string>(),
    chartStyles: new Map<string, string>(),
    chartColors: new Map<string, string>(),
    diagramDrawings: new Map<string, string>(),
  } satisfies PptxFiles as PptxFiles & { [K in "themeOverrides" | "chartRels"]: Map<string, string> } & { fonts: Map<string, Uint8Array> };
  const text = (data: Uint8Array) => new TextDecoder().decode(data);
  /** Kept by its path, and by the path as it reads ("my%20photo.png" is also "my photo.png"). */
  const keep = <T>(map: Map<string, T>, path: string, value: T) => {
    map.set(path, value);
    const plain = readable(path);
    if (plain !== path && !map.has(plain)) map.set(plain, value);
  };
  const xml: [RegExp, Map<string, string>][] = [
    [/^ppt\/slides\/_rels\/[^/]+\.xml\.rels$/, files.slideRels],
    [/^ppt\/slides\/[^/]+\.xml$/, files.slides],
    [/^ppt\/slideLayouts\/_rels\/[^/]+\.xml\.rels$/, files.slideLayoutRels],
    [/^ppt\/slideLayouts\/[^/]+\.xml$/, files.slideLayouts],
    [/^ppt\/slideMasters\/_rels\/[^/]+\.xml\.rels$/, files.slideMasterRels],
    [/^ppt\/slideMasters\/[^/]+\.xml$/, files.slideMasters],
    [/^ppt\/theme\/themeOverride[^/]*\.xml$/, files.themeOverrides],
    [/^ppt\/theme\/[^/]+\.xml$/, files.themes],
    [/^ppt\/charts\/_rels\/[^/]+\.xml\.rels$/, files.chartRels],
    [/^ppt\/charts\/style[^/]*\.xml$/, files.chartStyles],
    [/^ppt\/charts\/colors[^/]*\.xml$/, files.chartColors],
    [/^ppt\/charts\/[^/]+\.xml$/, files.charts],
    [/^ppt\/diagrams\/[^/]+\.xml$/, files.diagramDrawings],
  ];
  for (const [name, data] of Object.entries(zip)) {
    const path = name.replace(/\\/g, "/");
    if (path === "[Content_Types].xml") files.contentTypes = text(data);
    else if (path === "ppt/presentation.xml") files.presentation = text(data);
    else if (path === "ppt/_rels/presentation.xml.rels") files.presentationRels = text(data);
    else if (path === "ppt/tableStyles.xml") files.tableStyles = text(data);
    else if (path.startsWith("ppt/media/")) keep(files.media, path, data);
    else if (/^ppt\/fonts\/[^/]+\.fntdata$/i.test(path)) keep(files.fonts, path, data);
    else {
      const kind = xml.find(([like]) => like.test(path));
      if (kind) keep(kind[1], path, text(data));
    }
  }
  return files;
}
