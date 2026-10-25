import { describe, expect, it } from "vitest";
import { thumbUrl, videoPosterUrl } from "./media-urls";

describe("thumbnail addresses", () => {
  const image = "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1920,c_limit/scriptures/backgrounds/abc/flyer";
  const video = "https://res.cloudinary.com/demo/video/upload/q_auto,w_1920,c_limit/scriptures/backgrounds/abc/clip.mp4";

  it("asks Cloudinary for a small copy of a picture", () => {
    expect(thumbUrl(image)).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_240,c_limit/scriptures/backgrounds/abc/flyer");
    expect(thumbUrl("https://elsewhere.example/x.jpg")).toBe("https://elsewhere.example/x.jpg");
  });

  it("keeps an imported presentation's page", () => {
    const page = "https://res.cloudinary.com/demo/image/upload/pg_7,q_auto,w_1920,c_limit/scriptures/backgrounds/abc/imp_1.pptx.jpg";
    expect(thumbUrl(page)).toBe("https://res.cloudinary.com/demo/image/upload/pg_7,q_auto,w_240,c_limit/scriptures/backgrounds/abc/imp_1.pptx.jpg");
  });

  it("asks for a video's first frame as a picture", () => {
    expect(videoPosterUrl(video)).toBe("https://res.cloudinary.com/demo/video/upload/so_0,w_240,c_limit/scriptures/backgrounds/abc/clip.jpg");
    expect(videoPosterUrl(image)).toBeNull();
  });
});
