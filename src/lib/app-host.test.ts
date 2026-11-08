import { describe, expect, it } from "vitest";
import { APP_PASSES, CONSOLE_PATHS, hostOnlyFixes, isAppHost, siteHostOf } from "./app-host";

describe("the console's address", () => {
  it("knows its own host, and only when it's set up", () => {
    expect(isAppHost("app.reedark.com", "app.reedark.com")).toBe(true);
    expect(isAppHost("APP.reedark.com", "app.reedark.com")).toBe(true);
    expect(isAppHost("reedark.com", "app.reedark.com")).toBe(false);
    expect(isAppHost("app.reedark.com", null)).toBe(false);
  });

  it("finds the main site from any address", () => {
    expect(siteHostOf("app.reedark.com")).toBe("reedark.com");
    expect(siteHostOf("church.reedark.com")).toBe("reedark.com");
    expect(siteHostOf("www.reedark.com")).toBe("reedark.com");
    expect(siteHostOf("reedark.com")).toBe("reedark.com");
    expect(siteHostOf("app.localhost:3020")).toBe("localhost:3020");
  });

  it("moves the console's pages, not the website's", () => {
    for (const p of ["/scriptures", "/songs", "/slides/abc", "/history/1", "/settings/display", "/onboarding"]) expect(CONSOLE_PATHS.test(p)).toBe(true);
    for (const p of ["/", "/pricing", "/companion", "/c/grace", "/login", "/screen/abc", "/scripturesx"]) expect(CONSOLE_PATHS.test(p)).toBe(false);
  });

  it("serves sign-in, APIs, output screens and files on the console's address", () => {
    for (const p of ["/scriptures", "/login", "/signup", "/auth/callback", "/api/sermons/draft", "/screen/abc", "/sw.js", "/bibles/kjv.json"]) expect(APP_PASSES.test(p)).toBe(true);
    for (const p of ["/", "/pricing", "/companion", "/your-companion", "/c/grace"]) expect(APP_PASSES.test(p)).toBe(false);
  });
});

describe("hostOnlyFixes", () => {
  const SB = "sb-abc-auth-token";

  it("moves a sign-in onto the parent domain, once", () => {
    expect(hostOnlyFixes(`${SB}=x; other=1`, false)).toEqual({ remove: [SB], reshare: [SB] });
  });

  it("does nothing once moved, unless an old cookie turns up again", () => {
    expect(hostOnlyFixes(`${SB}=x`, true)).toEqual({ remove: [], reshare: [] });
    expect(hostOnlyFixes(`${SB}=old; ${SB}=new`, true)).toEqual({ remove: [SB], reshare: [] });
  });

  it("doesn't copy a cookie whose two values it can't tell apart", () => {
    expect(hostOnlyFixes(`${SB}.0=a; ${SB}.0=b; ${SB}.1=c`, false)).toEqual({ remove: [`${SB}.0`, `${SB}.1`], reshare: [`${SB}.1`] });
  });

  it("leaves a visitor who isn't signed in alone", () => {
    expect(hostOnlyFixes("theme=light", false)).toEqual({ remove: [], reshare: [] });
  });
});
