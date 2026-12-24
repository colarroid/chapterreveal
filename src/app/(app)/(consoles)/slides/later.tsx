"use client";

// The parts of Slides opened now and then (the page editor, importing a
// PowerPoint or PDF, announcements, making a template), left out of what the
// consoles load to open: about half a megabyte of code, for screens most
// services never open. Fetched once the console is up and quiet
// (fetchLater), so they open at once, and with the internet gone too (the
// offline worker keeps them, public/sw.js).

import dynamic from "next/dynamic";
import type { ComponentProps, ReactElement } from "react";
import type { ImportPresentation as Import } from "./import";
import { Dots } from "@/components/ui";

const editor = () => import("./canvas-editor").then((m) => m.CanvasEditor);
const importing = () => import("./import").then((m) => m.ImportPresentation);
const announcements = () => import("./announcements").then((m) => m.Announcements);
const write = () => import("./write-slides").then((m) => m.WriteSlides);
const saidDialog = () => import("./said-dialog").then((m) => m.SaidDialog);
const makeTemplate = () => import("./make-template").then((m) => m.MakeTemplate);

const loading = () => (
  <div className="grid flex-1 place-items-center text-muted">
    <Dots />
  </div>
);

export const CanvasEditor = dynamic(editor, { ssr: false, loading });
export const Announcements = dynamic(announcements, { ssr: false, loading });
export const WriteSlides = dynamic(write, { ssr: false, loading });
export const SaidDialog = dynamic(saidDialog, { ssr: false });
export const MakeTemplate = dynamic(makeTemplate, { ssr: false });
// dynamic() loses what kind of slide it adds.
export const ImportPresentation = dynamic(importing, { ssr: false, loading }) as <S>(props: ComponentProps<typeof Import<S>>) => ReactElement;

/** Fetches them all, one after another, once the page has nothing else to do. Returns what calls it off. */
export function fetchLater(): () => void {
  let stopped = false;
  const quiet = () => new Promise<void>((r) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => r(), { timeout: 10_000 }) : setTimeout(r, 1000)));
  const t = setTimeout(async () => {
    for (const get of [write, saidDialog, editor, importing, announcements, makeTemplate]) {
      await quiet();
      if (stopped) return;
      // Offline just now: asked for again when it's opened.
      await get().catch(() => {});
    }
  }, 4000);
  return () => {
    stopped = true;
    clearTimeout(t);
  };
}
