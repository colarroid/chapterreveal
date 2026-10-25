"use client";

// Pictures picked for a slide are made projector-sized in the browser
// before they're uploaded: a phone photo is 10 MB or more and 4,000 pixels
// across; the projector shows 1,920 at most. Smaller files upload in a
// fraction of the time on church internet, and nobody is told to "save a
// smaller copy".

/** The projector copy is this wide at most (lib/cloudinary.ts deliveryUrl). */
export const PICTURE_MAX_PX = 1920;
/** A file already small enough on the long side is still re-encoded above this. */
const SHRINK_OVER_BYTES = 2.5 * 1024 * 1024;
const JPEG_QUALITY = 0.86;

export const isHeic = (file: File) => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

/** Why a file can't be a slide picture, or null when it can (after shrinkPicture). */
export function pictureProblem(file: File): string | null {
  if (isHeic(file)) return "Chrome can't read HEIC photos. On an iPhone, share the photo as a JPEG, or set Settings, Camera, Formats to Most Compatible.";
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return "Use JPG, PNG or WebP pictures.";
  return null;
}

/**
 * The picture no wider or taller than the projector needs, as a JPEG (or
 * a PNG when it was one, to keep any transparency). The file itself when
 * it's already small. Throws with a plain message when it can't be read.
 */
export async function shrinkPicture(file: File): Promise<File> {
  const problem = pictureProblem(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap;
  try {
    // "from-image": turned the way the camera recorded it, so a portrait
    // photo doesn't come out on its side.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" couldn't be read as a picture. Use a JPG, PNG or WebP.`);
  }
  try {
    const scale = Math.min(1, PICTURE_MAX_PX / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= SHRINK_OVER_BYTES) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const png = file.type === "image/png";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, png ? "image/png" : "image/jpeg", JPEG_QUALITY));
    // No smaller: the original was fine after all.
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + (png ? ".png" : ".jpg"), { type: blob.type, lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
