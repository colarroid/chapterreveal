// What a console ran on, kept on its service (services.console, migration
// 0115): the window and the screen, touch or mouse, the kind of device and
// the browser. Nothing about the person. It tells the service check how
// churches really run ReedArk: a laptop full screen, half a screen beside
// another app, an iPad. The narrowest the window got during the service is
// kept too (minW), as a window squeezed mid-service matters as much.

import { LOADED_BUILD } from "@/lib/release";

export interface ConsoleInfo {
  /** The window, in CSS pixels. */
  w: number;
  h: number;
  /** The narrowest the window has been during this service. */
  minW: number;
  /** The screen it's on. */
  sw: number;
  sh: number;
  dpr: number;
  /** A finger (pointer: coarse) rather than a mouse or trackpad. */
  touch: boolean;
  /** Hover works (a mouse or trackpad). */
  hover: boolean;
  device: "ipad" | "iphone" | "android-tablet" | "android-phone" | "mac" | "windows" | "chromebook" | "linux" | "other";
  browser: "chrome" | "edge" | "safari" | "firefox" | "samsung" | "other";
  /** Less than three quarters of the screen's width: sharing it with another app. */
  split: boolean;
  /**
   * The version of ReedArk the console was running (the commit, short). A tab left open from before an update runs
   * the old one: on 2026-12-16 a church's sermon title went unheard that the new version hears, and the service check
   * couldn't tell which it ran.
   */
  build: string;
}

export function deviceOf(ua: string, touchPoints: number): ConsoleInfo["device"] {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return "ipad";
  if (/iPhone|iPod/.test(ua)) return "iphone";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "android-phone" : "android-tablet";
  if (/CrOS/.test(ua)) return "chromebook";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  if (/Linux/.test(ua)) return "linux";
  return "other";
}

export function browserOf(ua: string): ConsoleInfo["browser"] {
  if (/Edg\//.test(ua)) return "edge";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Firefox\/|FxiOS/.test(ua)) return "firefox";
  if (/Chrome\/|CriOS/.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

/** Now, in this browser; `minW` carried from what was seen before in the same service. */
export function consoleInfo(minW?: number): ConsoleInfo {
  const w = window.innerWidth;
  const sw = window.screen?.width || w;
  return {
    w,
    h: window.innerHeight,
    minW: Math.min(minW ?? w, w),
    sw,
    sh: window.screen?.height || window.innerHeight,
    dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    touch: window.matchMedia("(pointer: coarse)").matches,
    hover: window.matchMedia("(hover: hover)").matches,
    device: deviceOf(navigator.userAgent, navigator.maxTouchPoints || 0),
    browser: browserOf(navigator.userAgent),
    split: w < sw * 0.75,
    build: LOADED_BUILD.slice(0, 7),
  };
}
