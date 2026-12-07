import { describe, expect, it } from "vitest";
import { browserOf, deviceOf } from "./console-info";

const UA = {
  winChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  winEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  androidTablet: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  androidPhone: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  chromebook: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("deviceOf", () => {
  it("tells an iPad, which says it's a Mac, by its touch points", () => {
    expect(deviceOf(UA.macSafari, 5)).toBe("ipad");
    expect(deviceOf(UA.macSafari, 0)).toBe("mac");
  });
  it("knows the others", () => {
    expect(deviceOf(UA.winChrome, 0)).toBe("windows");
    expect(deviceOf(UA.androidTablet, 5)).toBe("android-tablet");
    expect(deviceOf(UA.androidPhone, 5)).toBe("android-phone");
    expect(deviceOf(UA.chromebook, 0)).toBe("chromebook");
  });
});

describe("browserOf", () => {
  it("tells Edge from Chrome, and Safari from both", () => {
    expect(browserOf(UA.winEdge)).toBe("edge");
    expect(browserOf(UA.winChrome)).toBe("chrome");
    expect(browserOf(UA.macSafari)).toBe("safari");
  });
});
