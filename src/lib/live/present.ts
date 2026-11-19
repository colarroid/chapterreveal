"use client";

import { useCallback, useEffect, useState } from "react";
import { confirmDialog } from "@/components/confirm";

// "Present on projector": open the output page filling the second monitor.
//
// What Chrome and Edge allow (2026): the Window Management API (asks the
// operator once, "Manage windows on all your displays") tells us where the
// other screen is, and once it's allowed a window opened from a click can
// open there full screen. We also hand the click's permission to the new
// window to go full screen, and the output page falls back to "click once
// to fill the screen". Safari and Firefox have neither: the window opens on
// the console's screen. The kiosk shortcut in Settings is the guaranteed route.

export const PROJECTOR_WINDOW = "scripture-projector";
export const PRESENT_MESSAGE = "scripture-present-fullscreen";

interface ScreenInfo {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary?: boolean;
}
interface ScreenDetails {
  screens: ScreenInfo[];
  currentScreen: ScreenInfo;
}

/**
 * Whether this site may see the other screens (Chrome's "Manage windows on
 * all your displays"): "prompt" until the operator answers the first time.
 */
async function screensPermission(): Promise<PermissionState | "unsupported"> {
  if (!("getScreenDetails" in window)) return "unsupported";
  try {
    return (await navigator.permissions.query({ name: "window-management" as PermissionName })).state;
  } catch {
    return "prompt";
  }
}

/** The screen that isn't the one the console is on, when there is one. */
async function otherScreen(): Promise<ScreenInfo | null> {
  const w = window as unknown as { getScreenDetails?: () => Promise<ScreenDetails> };
  if (!w.getScreenDetails) return null;
  try {
    const details = await w.getScreenDetails();
    return details.screens.find((s) => s !== details.currentScreen) ?? null;
  } catch {
    // Permission refused: open on this screen instead.
    return null;
  }
}

export type PresentResult = "opened" | "blocked" | "cancelled";

// The projector window this console opened. Lost on a console reload: the
// window carries on showing the output, and Present picks it up again.
let projector: Window | null = null;

export const isProjectorOpen = () => !!projector && !projector.closed;

// Whether the projector window fills its screen, as it last told us.
let projectorFull = false;
if (typeof window !== "undefined") {
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || typeof e.data !== "string") return;
    if (e.data === `${PRESENT_MESSAGE}:full`) projectorFull = true;
    else if (e.data === `${PRESENT_MESSAGE}:windowed`) projectorFull = false;
  });
}

/**
 * Makes the projector window fill its screen. Call it from a click in the
 * console: Chrome lets this window hand that click's permission to the
 * projector window (capability delegation), so nobody has to click on the
 * projector itself.
 */
export function fillProjectorScreen() {
  if (!isProjectorOpen()) return;
  try {
    projector!.postMessage(PRESENT_MESSAGE, { targetOrigin: location.origin, delegate: "fullscreen" } as WindowPostMessageOptions);
  } catch {
    projector!.postMessage(PRESENT_MESSAGE, location.origin);
  }
}

/** Closes the projector window. */
export function closeProjector() {
  projector?.close();
  projector = null;
  projectorFull = false;
}

/**
 * Whether the projector window is open, kept up to date (the operator may
 * close it themselves). Call the returned function after opening or closing
 * it to update at once.
 */
export function useProjectorOpen(): [boolean, () => void, boolean] {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const sync = useCallback(() => {
    const isOpen = isProjectorOpen();
    setOpen(isOpen);
    setFull(isOpen && projectorFull);
  }, []);
  useEffect(() => {
    const t = setInterval(sync, 1000);
    return () => clearInterval(t);
  }, [sync]);
  return [open, sync, full];
}

/**
 * Opens (or reuses) the projector window. Must be called from a click.
 * Returns "blocked" when the browser stopped the popup, so the caller can ask
 * the operator to allow pop-ups.
 */
export async function presentOnProjector(outputUrl: string): Promise<PresentResult> {
  // The first time on this computer Chrome asks whether the site may use the
  // other screens. Answering it uses up the operator's click, and a window
  // only opens full screen straight from a click: so once it's allowed, one
  // more click opens it there, full screen. After that, Present does it at once.
  const asked = (await screensPermission()) === "prompt";
  const screen = await otherScreen();
  if (asked && screen) {
    const go = await confirmDialog({
      title: "Projector screen found",
      body: "The projector opens on your other screen, filling it. From now on, Present does this straight away.",
      confirmLabel: "Present",
      cancelLabel: "Cancel",
    });
    if (!go) return "cancelled";
  }
  // On the other screen, filling it (Chrome opens it full screen once the
  // screens are allowed). With one screen only, a window: full screen it
  // would cover the console.
  const features = screen ? `popup,fullscreen,left=${screen.availLeft},top=${screen.availTop},width=${screen.availWidth},height=${screen.availHeight}` : "popup";
  const url = `${outputUrl}${outputUrl.includes("?") ? "&" : "?"}present=1`;
  const win = window.open(url, PROJECTOR_WINDOW, features);
  if (!win) return "blocked";
  projector = win;

  // Second way to get fullscreen: hand this click's permission to the new
  // window (Chrome's capability delegation), once it says it's ready.
  const onReady = (e: MessageEvent) => {
    if (e.source !== win || e.origin !== location.origin || e.data !== `${PRESENT_MESSAGE}:ready`) return;
    window.removeEventListener("message", onReady);
    try {
      win.postMessage(PRESENT_MESSAGE, { targetOrigin: location.origin, delegate: "fullscreen" } as WindowPostMessageOptions);
    } catch {
      win.postMessage(PRESENT_MESSAGE, location.origin);
    }
  };
  window.addEventListener("message", onReady);
  setTimeout(() => window.removeEventListener("message", onReady), 10_000);
  win.focus();
  return "opened";
}
