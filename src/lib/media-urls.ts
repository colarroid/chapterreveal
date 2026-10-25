// Smaller copies of a slide's picture or video for the console's lists,
// from the same Cloudinary address with a different transform. Browser
// safe: no keys here (see lib/cloudinary.ts for signing).

/** The projector copy's transform, as deliveryUrl() writes it. */
const IMAGE_FULL = "/image/upload/f_auto,q_auto,w_1920,c_limit/";
const VIDEO_FULL = "/video/upload/q_auto,w_1920,c_limit/";

/** A 240-pixel copy of a picture for a thumbnail; the address as given when it isn't one of ours. */
export function thumbUrl(url: string): string {
  return url.replace(IMAGE_FULL, "/image/upload/f_auto,q_auto,w_240,c_limit/");
}

/** A video's first frame as a small picture, for a thumbnail; null for an address that isn't one of ours. */
export function videoPosterUrl(url: string): string | null {
  if (!url.includes(VIDEO_FULL)) return null;
  return url.replace(VIDEO_FULL, "/video/upload/so_0,w_240,c_limit/").replace(/\.mp4$/, ".jpg");
}
