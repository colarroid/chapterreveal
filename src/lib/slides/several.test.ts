import { describe, expect, it } from "vitest";
import { alignLayers, boundsOf, distributeLayers, duplicateLayers, groupLayers, groupOf, moveLayers, newShape, parseCanvas, removeLayers, type CanvasDoc } from "./canvas";

const page = (...boxes: [number, number, number, number][]): CanvasDoc => ({
  v: 1,
  background: { color: "#000000", dim: 0 },
  layers: boxes.map(([x, y, w, h], i) => ({ ...newShape("rect"), id: `l${i}`, x, y, w, h })),
});
const at = (d: CanvasDoc) => d.layers.map((l) => [l.x, l.y]);

describe("several layers", () => {
  it("align to each other, or one alone to the page", () => {
    const d = page([100, 100, 200, 100], [500, 300, 100, 100]);
    expect(at(alignLayers(d, ["l0", "l1"], "left"))).toEqual([[100, 100], [100, 300]]);
    expect(at(alignLayers(d, ["l0", "l1"], "right"))).toEqual([[400, 100], [500, 300]]);
    expect(at(alignLayers(d, ["l0", "l1"], "middle"))).toEqual([[100, 200], [500, 200]]);
    expect(at(alignLayers(d, ["l1"], "center"))[1]).toEqual([910, 300]);
  });
  it("a group aligns to the page as one", () => {
    const d = groupLayers(page([100, 100, 100, 100], [300, 200, 100, 100]), ["l0", "l1"], true);
    expect(at(alignLayers(d, ["l0", "l1"], "left"))).toEqual([[0, 100], [200, 200]]);
  });
  it("spaces them evenly, the ends staying put", () => {
    const d = page([0, 0, 100, 100], [150, 0, 100, 100], [600, 0, 100, 100]);
    expect(at(distributeLayers(d, ["l0", "l1", "l2"], "x"))).toEqual([[0, 0], [300, 0], [600, 0]]);
  });
  it("groups, finds the group, ungroups, and keeps the group through saving", () => {
    const d = groupLayers(page([0, 0, 10, 10], [20, 0, 10, 10], [40, 0, 10, 10]), ["l0", "l2"], true);
    expect(groupOf(d, "l2")).toEqual(["l0", "l2"]);
    expect(groupOf(d, "l1")).toEqual(["l1"]);
    expect(groupOf(parseCanvas(d, () => false), "l0")).toEqual(["l0", "l2"]);
    expect(groupOf(groupLayers(d, ["l0", "l2"], false), "l0")).toEqual(["l0"]);
  });
  it("moves, copies (a group's copies their own group) and removes together", () => {
    const d = groupLayers(page([0, 0, 10, 10], [20, 0, 10, 10]), ["l0", "l1"], true);
    expect(at(moveLayers(d, ["l0", "l1"], 5, 7))).toEqual([[5, 7], [25, 7]]);
    const c = duplicateLayers(d, ["l0", "l1"]);
    expect(c.ids).toHaveLength(2);
    expect(groupOf(c.doc, c.ids[0])).toEqual(c.ids);
    expect(groupOf(c.doc, "l0")).toEqual(["l0", "l1"]);
    expect(removeLayers(c.doc, c.ids).layers.map((l) => l.id)).toEqual(["l0", "l1"]);
    expect(boundsOf(d.layers)).toEqual({ x: 0, y: 0, w: 30, h: 10 });
  });
});
