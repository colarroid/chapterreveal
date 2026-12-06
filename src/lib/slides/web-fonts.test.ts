import { describe, expect, it } from "vitest";
import { facesFor, facesIn, fontsNamed, googleCss, wantedFont } from "./web-fonts";

describe("fonts a PowerPoint names but didn't bring", () => {
  it("finds the first font of each list, not the deck's own, nor ones every screen has", () => {
    const html = [
      `<div style="font-family: &quot;Montserrat ExtraBold&quot;, system-ui, sans-serif; font-size: 40px">A</div>`,
      `<span style="font-family: 'Bebas Neue', system-ui">B</span><span style="font-family: Calibri, 'Carlito'">C</span>`,
      `<span style="font-family: rdkf-1a2b, sans-serif">D</span>`,
    ];
    expect(fontsNamed(html, new Set(["rdkf-1a2b"]))).toEqual(["Montserrat ExtraBold", "Bebas Neue"]);
  });

  it("reads a weight or italic in the name", () => {
    expect(wantedFont("Montserrat ExtraBold")).toEqual({ family: "Montserrat ExtraBold", base: "Montserrat", weight: 800, italic: false });
    expect(wantedFont("Poppins SemiBold Italic")).toEqual({ family: "Poppins SemiBold Italic", base: "Poppins", weight: 600, italic: true });
    expect(wantedFont("Open Sans")).toEqual({ family: "Open Sans", base: "Open Sans", weight: undefined, italic: false });
    expect(wantedFont("Montserrat Black")).toMatchObject({ base: "Montserrat", weight: 900 });
  });

  it("asks Google with every style, and keeps only Google's own files", () => {
    expect(googleCss("Bebas Neue")).toMatch(/^https:\/\/fonts\.googleapis\.com\/css\?family=Bebas\+Neue:100,/);
    const css = `/* latin */
@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/montserrat/a.woff2) format('woff2'); unicode-range: U+0000-00FF; }
@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: 800; src: url(https://fonts.gstatic.com/s/montserrat/b.woff2) format('woff2'); unicode-range: U+0000-00FF; }
@font-face { font-family: 'Montserrat'; font-style: italic; font-weight: 800; src: url(https://fonts.gstatic.com/s/montserrat/c.woff2) format('woff2'); }
@font-face { font-family: 'X'; src: url(https://evil.example/x.woff2); }`;
    const faces = facesIn(css);
    expect(faces.map((f) => f.src.slice(-7))).toEqual(["a.woff2", "b.woff2", "c.woff2"]);
    // "Montserrat ExtraBold": the 800 files, for any weight asked of that name.
    expect(facesFor(wantedFont("Montserrat ExtraBold"), faces)).toEqual([{ style: "normal", weight: 0, src: "https://fonts.gstatic.com/s/montserrat/b.woff2", unicodeRange: "U+0000-00FF" }]);
    // "Montserrat": all of it, as Google gives it.
    expect(facesFor(wantedFont("Montserrat"), faces)).toHaveLength(3);
  });
});
