"use client";

// Where a video played from the computer is (lib/slides/local-video.ts).
// Chrome and Edge can keep a handle to a file the operator picked, so next
// Sunday it opens without picking it again (the browser may ask once to
// allow it). Kept in this browser's IndexedDB, by slide, on this computer
// only. Other browsers get the file for this visit; after a reload it's
// picked again.

const DB = "reedark-local-videos";
const STORE = "handles";

interface FileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
}

type Picker = (o: { types: { description: string; accept: Record<string, string[]> }[]; multiple?: boolean }) => Promise<FileHandle[]>;

const picker = (): Picker | undefined => (typeof window !== "undefined" ? (window as unknown as { showOpenFilePicker?: Picker }).showOpenFilePicker : undefined);

/** Whether this browser can remember a file between visits. */
export const canRemember = () => !!picker();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const ACCEPT: Record<string, string[]> = { "video/mp4": [".mp4", ".m4v"], "video/webm": [".webm"], "video/quicktime": [".mov"] };

/**
 * Asks the operator for a video. With a handle (Chrome, Edge) it can be
 * remembered for the slide; otherwise just the file, for this visit.
 * Null when they cancel.
 */
export async function pickVideo(fallback: () => Promise<File | null>): Promise<{ file: File; handle: FileHandle | null } | null> {
  const open = picker();
  if (!open) {
    const file = await fallback();
    return file ? { file, handle: null } : null;
  }
  try {
    const [handle] = await open({ types: [{ description: "Videos", accept: ACCEPT }], multiple: false });
    return handle ? { file: await handle.getFile(), handle } : null;
  } catch (e) {
    // Cancelled.
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

/** Keeps a slide's file handle on this computer. */
export const rememberFile = (slideId: string, handle: FileHandle) => withStore("readwrite", (s) => s.put(handle, slideId)).then(() => {});

export const forgetFile = (slideId: string) => withStore("readwrite", (s) => s.delete(slideId)).then(() => {});

export type Found = { file: File } | { needs: "permission"; name: string } | { needs: "pick" };

/**
 * A slide's file on this computer: there; or the browser must be allowed
 * to open it again (one click); or it has to be picked (never picked here,
 * moved, or a browser that can't remember).
 */
export async function findFile(slideId: string, ask = false): Promise<Found> {
  const handle = await withStore<FileHandle>("readonly", (s) => s.get(slideId) as IDBRequest<FileHandle>);
  if (!handle) return { needs: "pick" };
  try {
    let state = (await handle.queryPermission?.({ mode: "read" })) ?? "granted";
    if (state === "prompt" && ask) state = (await handle.requestPermission?.({ mode: "read" })) ?? "denied";
    if (state === "prompt") return { needs: "permission", name: handle.name };
    if (state !== "granted") return { needs: "pick" };
    return { file: await handle.getFile() };
  } catch {
    // Moved, renamed or deleted since.
    return { needs: "pick" };
  }
}

/** The length of a video in seconds, or null when the browser can't play it. */
export function videoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (d: number | null) => {
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => done(null);
    v.src = url;
  });
}
