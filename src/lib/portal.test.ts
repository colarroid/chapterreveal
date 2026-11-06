import { describe, expect, it } from "vitest";
import { isPortalHost, MAIN_SITE_ONLY, mainHostOf, MOVED_TO_PORTAL, PORTAL_PASSES, portalHostOf, portalPath, portalUrl } from "./portal";

describe("the platform's address", () => {
  it("is known on the live site and on this computer", () => {
    expect(isPortalHost("church.reedark.com")).toBe(true);
    expect(isPortalHost("church.localhost:3020")).toBe(true);
    expect(isPortalHost("reedark.com")).toBe(false);
    expect(isPortalHost("churchill.reedark.com")).toBe(false);
    expect(isPortalHost(null)).toBe(false);
  });

  it("goes between the two addresses", () => {
    expect(portalHostOf("reedark.com")).toBe("church.reedark.com");
    expect(portalHostOf("www.reedark.com")).toBe("church.reedark.com");
    expect(mainHostOf("church.localhost:3020")).toBe("localhost:3020");
    expect(portalUrl("/sermons/1")).toBe("https://church.reedark.com/sermons/1");
  });

  it("maps its pages into the app", () => {
    expect(portalPath("/")).toBe("/portal");
    expect(portalPath("/sermons/1")).toBe("/portal/sermons/1");
  });

  it("leaves APIs, sign-in links and files alone", () => {
    for (const path of ["/api/sermons/draft", "/auth/callback", "/icon.svg", "/brand/app-icon-192.png"]) expect(PORTAL_PASSES.test(path)).toBe(true);
    for (const path of ["/", "/sermons", "/members", "/login"]) expect(PORTAL_PASSES.test(path)).toBe(false);
  });

  it("knows which pages belong where", () => {
    expect(MAIN_SITE_ONLY.test("/signup")).toBe(true);
    expect(MAIN_SITE_ONLY.test("/sermons")).toBe(false);
    expect(MOVED_TO_PORTAL.test("/sermons/1")).toBe(true);
    expect(MOVED_TO_PORTAL.test("/members")).toBe(true);
    expect(MOVED_TO_PORTAL.test("/sermon-summaries")).toBe(false);
  });
});
