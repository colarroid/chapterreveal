import { describe, expect, it } from "vitest";
import { slidePieces } from "./pptx-pieces";

const shape = (i: number) => `<p:sp><p:nvSpPr><p:cNvPr id="${i}" name="a > b"/></p:nvSpPr><p:txBody><a:t>${"x".repeat(200)}</a:t></p:txBody></p:sp>`;
const group = (i: number) => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${i}"/></p:nvGrpSpPr><p:grpSpPr/>${shape(i + 1)}</p:grpSp>`;
const slide = (shapes: string) => `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:bg/><p:spTree><p:nvGrpSpPr><p:cNvPr id="1"/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld><p:timing/></p:sld>`;
const inside = (piece: string) => piece.slice(piece.indexOf("<p:grpSpPr/>") + 12, piece.lastIndexOf("</p:spTree>"));

describe("slidePieces", () => {
  it("cuts between shapes and groups, every one there once, in order", () => {
    const shapes = Array.from({ length: 30 }, (_, i) => (i % 4 ? shape(i * 10) : group(i * 10))).join("");
    const pieces = slidePieces(slide(shapes), 1000);
    expect(pieces.length).toBeGreaterThan(5);
    expect(pieces.map(inside).join("")).toBe(shapes);
    for (const p of pieces) expect(p.replace(inside(p), "")).toBe(slide(""));
  });
  it("leaves a small slide, or one it can't be sure of, whole", () => {
    expect(slidePieces(slide(shape(1)))).toEqual([slide(shape(1))]);
    const odd = slide(`<!-- </p:sp> -->${shape(1)}${shape(2)}`);
    expect(slidePieces(odd, 50)).toEqual([odd]);
    expect(slidePieces("<p:sld>" + "x".repeat(500) + "</p:sld>", 50)).toHaveLength(1);
  });
});
