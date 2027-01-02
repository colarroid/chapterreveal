import { describe, expect, it } from "vitest";
import { canvasFileIds, canvasPictures, newQr, parseCanvas, type QrLayer } from "./canvas";
import { QR_STYLES, qrDrawing, qrScans, qrUrl } from "./qr";

const OWN = "https://res.cloudinary.com/x/image/upload/scriptures/slides/c/logo.png";
const media = (u: unknown) => u === OWN;

describe("a QR code's link", () => {
  it("is a web address, https:// put on when it's left out", () => {
    expect(qrUrl(" hopechapel.org/give ")).toBe("https://hopechapel.org/give");
    expect(qrUrl("https://forms.gle/AbC?x=1#y")).toBe("https://forms.gle/AbC?x=1#y");
    expect(qrUrl("http://hopechapel.org.ng")).toBe("http://hopechapel.org.ng");
  });
  it("is nothing else", () => {
    for (const t of ["", "give", "https://", "hope chapel.org", "javascript:alert(1)", "ftp://a.org", "localhost:3000", "192.168.1.4", `a.org/${"x".repeat(600)}`, null, 7]) expect(qrUrl(t)).toBeNull();
  });
});

describe("its drawing", () => {
  it("is different in each style, and the same size", () => {
    const all = QR_STYLES.map((s) => qrDrawing("https://hopechapel.org/give", s, false));
    expect(new Set(all.map((d) => d.path)).size).toBe(3);
    expect(new Set(all.map((d) => d.size)).size).toBe(1);
    expect(all.every((d) => d.logo === null)).toBe(true);
  });
  it("leaves the middle for a logo, centred", () => {
    const d = qrDrawing("https://hopechapel.org/give", "square", true);
    expect(d.logo!.at * 2 + d.logo!.size).toBe(d.size);
    expect(d.logo!.size / d.size).toBeLessThan(0.26);
  });
  it("says when phones can't read its colours", () => {
    expect(qrScans("#000000", "#ffffff")).toBe(true);
    expect(qrScans("#0b5d2b", "#ffffff")).toBe(true);
    expect(qrScans("#ffffff", "#000000")).toBe(false);
    expect(qrScans("#cccccc", "#ffffff")).toBe(false);
  });
});

describe("a QR code on a slide", () => {
  const read = (l: unknown) => parseCanvas({ layers: [l] }, media).layers[0] as QrLayer | undefined;
  it("is kept as it was made", () => {
    const l = { ...newQr("https://hopechapel.org"), style: "dots" as const, logo: { src: OWN, public_id: "scriptures/slides/c/logo" } };
    expect(read(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });
  it("takes only a web address, this app's own logo and plain colours", () => {
    expect(read({ type: "qr", url: "javascript:alert(1)" })).toBeUndefined();
    expect(read({ type: "qr", url: "https://a.org", style: "odd", color: "transparent", background: "red", logo: { src: "https://evil.example/x.png" } })).toMatchObject({ style: "rounded", color: "#000000", background: "#ffffff" });
    expect(read({ type: "qr", url: "https://a.org", logo: { src: "https://evil.example/x.png" } })!.logo).toBeUndefined();
  });
  it("has its logo fetched ahead, and deleted with the slide", () => {
    const doc = parseCanvas({ layers: [{ ...newQr("https://a.org"), logo: { src: OWN, public_id: "p/logo" } }] }, media);
    expect(canvasPictures(doc)).toEqual([OWN]);
    expect(canvasFileIds(doc)).toEqual(["p/logo"]);
  });
});
