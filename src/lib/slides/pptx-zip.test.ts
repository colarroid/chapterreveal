import { RECOMMENDED_ZIP_LIMITS, parseZip } from "@aiden0z/pptx-renderer";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ZIP_LIMITS, pptxFiles, unzipPptx } from "./pptx-zip";

const parts = [
  "[Content_Types].xml",
  "ppt/presentation.xml",
  "ppt/_rels/presentation.xml.rels",
  "ppt/tableStyles.xml",
  "ppt/presProps.xml",
  "ppt/slides/slide1.xml",
  "ppt/slides/slide10.xml",
  "ppt/slides/_rels/slide1.xml.rels",
  "ppt/slideLayouts/slideLayout1.xml",
  "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
  "ppt/slideMasters/slideMaster1.xml",
  "ppt/slideMasters/_rels/slideMaster1.xml.rels",
  "ppt/theme/theme1.xml",
  "ppt/theme/themeOverride1.xml",
  "ppt/theme/_rels/theme1.xml.rels",
  "ppt/charts/chart1.xml",
  "ppt/charts/chartEx1.xml",
  "ppt/charts/style1.xml",
  "ppt/charts/colors1.xml",
  "ppt/charts/_rels/chart1.xml.rels",
  "ppt/diagrams/drawing1.xml",
  "ppt/diagrams/data1.xml",
  "ppt/notesSlides/notesSlide1.xml",
  "ppt/media/image1.png",
  "ppt/media/my%20photo.jpg",
  "ppt/fonts/font1.fntdata",
  "docProps/thumbnail.jpeg",
];

describe("opening a PowerPoint once", () => {
  it("sorts its parts exactly as the renderer does", async () => {
    const bytes = zipSync(Object.fromEntries(parts.map((p) => [p, strToU8(`<a>${p} é “Yésù”</a>`)])));
    const theirs = await parseZip(bytes.slice().buffer, RECOMMENDED_ZIP_LIMITS);
    const ours = pptxFiles(unzipPptx(bytes));
    const plain = (f: object) =>
      Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v instanceof Map ? Object.fromEntries([...v].map(([p, d]) => [p, typeof d === "string" ? d : [...d]])) : v]));
    expect(plain(ours)).toEqual(plain(theirs));
    expect(ours.media.has("ppt/media/my photo.jpg")).toBe(true);
  });

  it("keeps the renderer's limits", () => {
    expect(ZIP_LIMITS).toEqual({
      entries: RECOMMENDED_ZIP_LIMITS.maxEntries,
      entryBytes: RECOMMENDED_ZIP_LIMITS.maxEntryUncompressedBytes,
      totalBytes: RECOMMENDED_ZIP_LIMITS.maxTotalUncompressedBytes,
      mediaBytes: RECOMMENDED_ZIP_LIMITS.maxMediaBytes,
    });
    expect(() => unzipPptx(zipSync({ "ppt/media/big.bin": new Uint8Array((32 << 20) + 1) }))).toThrow(/too much/);
    expect(() => unzipPptx(strToU8("not a zip"))).toThrow();
  });
});
