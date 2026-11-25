import { expect, it } from "vitest";
import { pictureUrls } from "./offline-kit";
it("finds pictures", () => {
  const a = "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,w_1920,c_limit/scriptures/backgrounds/c/a.jpg";
  const v = "https://res.cloudinary.com/x/video/upload/v1/b.mp4";
  const data = [{ image_url: a, canvas: { background: { image: a } }, body: `<div style="background:url(${a.replace("a.jpg", "b.png")})"></div><img src="${a.replace("a.jpg", "c.webp")}">` }, { v }];
  expect(pictureUrls(data).sort()).toEqual([a, a.replace("a.jpg", "b.png"), a.replace("a.jpg", "c.webp")].sort());
});
