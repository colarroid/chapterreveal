import { describe, expect, it } from "vitest";
import { adoptable, asTemplateSlide, categoryId, cleanTemplate, templateFiles } from "./templates";
import { canvasFileIds } from "./canvas";

const canvas = {
  v: 1,
  background: { color: "#000000", image: "/templates/prayer-point/night.jpg", public_id: "scriptures/backgrounds/admin/bg", dim: 0 },
  layers: [
    {
      id: "a",
      type: "image",
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      rotation: 0,
      opacity: 1,
      src: "/templates/prayer-point/cross.png",
      public_id: "scriptures/backgrounds/admin/cross",
      fit: "contain",
      radius: 0,
    },
    {
      id: "b",
      type: "text",
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      rotation: 0,
      opacity: 1,
      text: "Pray",
      font: "inter",
      size: 40,
      weight: 600,
      color: "#ffffff",
      align: "left",
      valign: "top",
      lineHeight: 1,
      letterSpacing: 0,
    },
  ],
};

describe("slide templates", () => {
  it("reads a template row, keeping its pictures", () => {
    const t = cleanTemplate({ id: "t1", category_id: "prayer-point", name: "Night", look: "Dark", slides: [{ title: "One", canvas }], published: true, created_at: "2026-12-11" })!;
    expect(t.slides).toHaveLength(1);
    expect(t.slides[0].canvas.background.image).toBe("/templates/prayer-point/night.jpg");
    expect(t.slides[0].canvas.layers).toHaveLength(2);
  });

  it("drops a row without slides or a name", () => {
    expect(cleanTemplate({ id: "t1", name: "Empty", slides: [] })).toBeNull();
    expect(cleanTemplate({ id: "t1", slides: [{ title: "x", canvas }] })).toBeNull();
  });

  it("gives churches copies without the template's file ids, so their deletes never touch them", () => {
    const t = cleanTemplate({ id: "t1", name: "Night", slides: [{ title: "One", canvas }] })!;
    const copy = adoptable(t.slides[0].canvas);
    expect(canvasFileIds(copy)).toEqual([]);
    expect(copy.background.image).toBe("/templates/prayer-point/night.jpg");
    // The template itself is untouched.
    expect(canvasFileIds(t.slides[0].canvas).length).toBeGreaterThan(0);
  });

  it("lists every file a template shows", () => {
    expect(templateFiles([{ canvas }, { canvas }]).sort()).toEqual(["scriptures/backgrounds/admin/bg", "scriptures/backgrounds/admin/cross"]);
  });

  it("makes a category id from its name", () => {
    expect(categoryId("Offering & tithes")).toBe("offering-tithes");
    expect(categoryId("  Prayer point ")).toBe("prayer-point");
    expect(categoryId("!!!")).toBe("category");
  });

  it("takes an imported presentation's slides as a template's", () => {
    expect(asTemplateSlide({ title: "One", kind: "canvas", canvas, image_url: null, public_id: null, fit: null })).toEqual({ title: "One", canvas });
    // A page that came in as a picture: that picture behind an empty page, its file kept with the template.
    const page = asTemplateSlide({
      title: "Page 2",
      kind: "image",
      canvas: null,
      image_url: "https://res.cloudinary.com/x/image/upload/a/scriptures/backgrounds/c/p",
      public_id: "scriptures/backgrounds/c/p",
      fit: "contain",
    })!;
    expect(canvasFileIds(page.canvas)).toEqual(["scriptures/backgrounds/c/p"]);
    expect((page.canvas as { background: { fit?: string } }).background.fit).toBe("contain");
    // Nothing a template can show (a countdown, a text slide).
    expect(asTemplateSlide({ title: "Clock", kind: "countdown", canvas: null, image_url: null, public_id: null, fit: null })).toBeNull();
  });
});
