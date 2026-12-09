// Uploading a slide's picture or video: to Cloudinary, signed by api/slides/sign.

import { Cancelled, stopIfCancelled } from "@/lib/background-tasks";
import type { Uploaded } from "./canvas-editor";

export const IMAGE_MAX = 8 * 1024 * 1024;

/** Uploads one file to Cloudinary; returns its id there. `adding`: to an existing slide. */
export async function uploadFile(file: File, video: boolean, adding: boolean, onProgress: (f: number) => void, signal?: AbortSignal): Promise<string> {
  const signRes = await fetch("/api/slides/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: video ? "video" : "image", adding }),
  });
  const signed = await signRes.json().catch(() => ({}));
  if (!signRes.ok) throw new Error(signed.error ?? "Couldn't start the upload.");
  const form = new FormData();
  for (const [k, v] of Object.entries(signed.fields as Record<string, string>)) form.append(k, v);
  form.append("file", file, file.name);
  stopIfCancelled(signal);
  const uploaded = await new Promise<{ public_id: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Stopped from the pill (lib/background-tasks): cut off.
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.onabort = () => reject(new Cancelled());
    xhr.open("POST", signed.url);
    xhr.upload.onprogress = (e) => e.total && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const d = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) resolve(d);
      else reject(new Error(d.error?.message ? `Upload failed: ${d.error.message}` : "Upload failed."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check the connection and try again."));
    xhr.send(form);
  });
  return uploaded.public_id;
}

/** A picture for a designed slide: into the church's storage, as the projector loads it. */
export async function uploadCanvasPicture(file: File, onProgress: (done: number) => void): Promise<Uploaded | { error: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
  if (file.size > IMAGE_MAX) return { error: "That picture is over 8 MB. Save a smaller copy (1920 pixels wide is plenty)." };
  return uploadFile(file, false, true, onProgress).then(
    (id) => ({ url: `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload/f_auto,q_auto,w_1920,c_limit/${id}`, public_id: id }),
    (e: unknown) => ({ error: e instanceof Error ? e.message : "Upload failed." }),
  );
}

/** Pictures a designed slide no longer shows: deleted from storage unless another slide shows them (api/slides/canvas-files). */
export function discardCanvasPictures(publicIds: string[]) {
  void fetch("/api/slides/canvas-files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_ids: publicIds }), keepalive: true }).catch(() => {});
}

