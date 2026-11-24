// Cloudinary, server side only: signing uploads and deleting files. The API
// secret never reaches the browser.
//   NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME  the account's cloud name
//   CLOUDINARY_API_KEY                 API key (Settings > API Keys)
//   CLOUDINARY_API_SECRET              API secret, server only
import { createHash } from "node:crypto";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function cloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

/** Cloudinary's request signature: the params sorted, joined, then the secret, SHA-1. */
export function sign(params: Record<string, string | number>, secret: string): string {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(base + secret).digest("hex");
}

/** The projector copy of a video. Prepared at upload (see /api/backgrounds/sign), so it must match deliveryUrl exactly. */
export const VIDEO_TRANSFORM = "q_auto,w_1920,c_limit";

/** Where a church's backgrounds go in Cloudinary. */
export const churchFolder = (churchId: string) => `scriptures/backgrounds/${churchId}`;

/**
 * The link the projector loads: compressed for the screen and no wider than
 * 1920 px. Videos stay MP4 so every browser and vMix can play them.
 */
export function deliveryUrl(cloudName: string, kind: "image" | "video", publicId: string): string {
  const transform = kind === "image" ? "f_auto,q_auto,w_1920,c_limit" : VIDEO_TRANSFORM;
  const ext = kind === "video" ? ".mp4" : "";
  return `https://res.cloudinary.com/${cloudName}/${kind}/upload/${transform}/${publicId}${ext}`;
}

// Presentation files the Aspose add-on converts (it must be enabled on the
// Cloudinary account). Listed with the browser-safe addresses.
export { OFFICE_SLIDES } from "./media-urls";

/**
 * One page of an imported presentation (a PDF, or PowerPoint converted to
 * one) as a projector-sized picture. Pages count from 1.
 */
export function pageUrl(cloudName: string, publicId: string, page: number): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/pg_${page},q_auto,w_1920,c_limit/${publicId}.jpg`;
}

const adminAuth = (config: CloudinaryConfig) => `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}`;

/**
 * A file's details from Cloudinary's Admin API, or null when it isn't
 * there (yet: a PowerPoint is still being converted). `pages`: include how
 * many pages a PDF has.
 */
export async function resourceInfo(config: CloudinaryConfig, kind: "image" | "raw", publicId: string, pages = false): Promise<Record<string, unknown> | null> {
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/resources/${kind}/upload/${path}${pages ? "?pages=true" : ""}`, {
    headers: { Authorization: adminAuth(config) },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cloudinary answered ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Has Cloudinary fetch a file from an address and keep it: as an image (a PDF from Google Slides), or as a file (raw: its PowerPoint). */
export async function uploadFromUrl(config: CloudinaryConfig, url: string, params: Record<string, string | number>, kind: "image" | "raw" = "image"): Promise<Record<string, unknown>> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signed = { ...params, timestamp };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(signed).map(([k, v]) => [k, String(v)])), file: url, api_key: config.apiKey, signature: sign(signed, config.apiSecret) });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/${kind}/upload`, { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? `Cloudinary answered ${res.status}`);
  return data;
}

/** Deletes a file from Cloudinary. Missing files count as deleted. */
export async function destroy(config: CloudinaryConfig, kind: "image" | "video" | "raw", publicId: string): Promise<boolean> {
  const timestamp = Math.floor(Date.now() / 1000);
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: config.apiKey,
    signature: sign({ public_id: publicId, timestamp }, config.apiSecret),
  });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/${kind}/destroy`, { method: "POST", body });
  if (!res.ok) return false;
  const data = (await res.json()) as { result?: string };
  return data.result === "ok" || data.result === "not found";
}
