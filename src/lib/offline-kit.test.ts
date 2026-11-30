import { expect, it } from "vitest";
import { offlineReadiness, pictureUrls, type KitPart } from "./offline-kit";
it("finds pictures", () => {
  const a = "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,w_1920,c_limit/scriptures/backgrounds/c/a.jpg";
  const v = "https://res.cloudinary.com/x/video/upload/v1/b.mp4";
  const data = [{ image_url: a, canvas: { background: { image: a } }, body: `<div style="background:url(${a.replace("a.jpg", "b.png")})"></div><img src="${a.replace("a.jpg", "c.webp")}">` }, { v }];
  expect(pictureUrls(data).sort()).toEqual([a, a.replace("a.jpg", "b.png"), a.replace("a.jpg", "c.webp")].sort());
});

const part = (key: KitPart["key"], state: KitPart["state"], done = 0, total = 0): KitPart => ({ key, label: key, state, done, total, unit: "bytes" });

it("ready for offline once the verse finder and v2 are both in; how far by their bytes until then", () => {
  const bibles = part("bibles", "done");
  expect(offlineReadiness([bibles, part("verses", "waiting"), part("listening", "waiting")])).toEqual({ state: "getting", share: 0 });
  expect(offlineReadiness([bibles, part("verses", "done"), part("listening", "loading", 50, 100)]).share).toBeCloseTo(0.625);
  expect(offlineReadiness([bibles, part("verses", "done"), part("listening", "done")])).toEqual({ state: "ready", share: 1 });
  expect(offlineReadiness([bibles, part("verses", "done"), part("listening", "failed")]).state).toBe("failed");
});

