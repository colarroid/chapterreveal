import { describe, expect, it } from "vitest";
import { APP_PASSES, AUTH_PATHS, centralSignIn, CONSOLE_PATHS, hostOnlyFixes, isAppHost, onApp, onSite, safeReturn, siteHostOf } from "./app-host";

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

describe("one sign-in page", () => {
  it("knows the sign-in pages", () => {
    for (const p of ["/login", "/signup", "/forgot-password", "/reset-password"]) expect(AUTH_PATHS.test(p)).toBe(true);
    for (const p of ["/", "/auth/callback", "/loginx", "/companion"]) expect(AUTH_PATHS.test(p)).toBe(false);
  });

  it("sends the main site's sign-in to the console's address, coming back after", () => {
    expect(centralSignIn("/login", "?next=/companion&for=member", "https://reedark.com", "app.reedark.com", false)).toBe(
      "https://app.reedark.com/login?next=https%3A%2F%2Freedark.com%2Fcompanion&for=member",
    );
    expect(centralSignIn("/login", "", "https://reedark.com", "app.reedark.com", false)).toBe("https://app.reedark.com/login");
    expect(centralSignIn("/signup", "?invite=abc", "https://reedark.com", "app.reedark.com", false)).toBe("https://app.reedark.com/signup?invite=abc");
  });

  it("brings the church platform back to itself, and says it's for church admins", () => {
    expect(centralSignIn("/login", "", "https://church.reedark.com", "app.reedark.com", true)).toBe(
      "https://app.reedark.com/login?next=https%3A%2F%2Fchurch.reedark.com%2F&for=church",
    );
  });

  it("drops a return address that isn't a path", () => {
    expect(centralSignIn("/login", "?next=https://evil.com", "https://reedark.com", "app.reedark.com", false)).toBe("https://app.reedark.com/login");
  });

  it("only goes back to ReedArk's own addresses", () => {
    expect(safeReturn("/companion", "app.reedark.com")).toBe("/companion");
    expect(safeReturn("https://church.reedark.com/", "app.reedark.com")).toBe("https://church.reedark.com/");
    expect(safeReturn("https://reedark.com/companion", "app.reedark.com")).toBe("https://reedark.com/companion");
    expect(safeReturn("https://evil.com/", "app.reedark.com")).toBeNull();
    expect(safeReturn("https://reedark.com.evil.com/", "app.reedark.com")).toBeNull();
    expect(safeReturn("http://church.reedark.com/", "app.reedark.com")).toBeNull();
    expect(safeReturn("//evil.com", "app.reedark.com")).toBeNull();
    expect(safeReturn("/\\evil.com", "app.reedark.com")).toBeNull();
    expect(safeReturn("javascript:alert(1)", "app.reedark.com")).toBeNull();
    expect(safeReturn("http://church.localhost:3020/", "app.localhost:3020")).toBe("http://church.localhost:3020/");
  });
});

describe("links from the main site to the console", () => {
  it("go straight to the console's address, with no redirect for a page fetched ahead to fail on", () => {
    expect(onApp("/scriptures", "app.reedark.com")).toBe("//app.reedark.com/scriptures");
    expect(onApp("/signup", "app.reedark.com")).toBe("//app.reedark.com/signup");
    expect(onApp("/login", "app.reedark.com")).toBe("//app.reedark.com/login");
    expect(onApp("/features", "app.reedark.com")).toBe("/features");
    expect(onApp("/scriptures", null)).toBe("/scriptures");
  });
});

describe("links from the console to the main site", () => {
  it("go straight to the main site's address", () => {
    expect(onSite("/your-companion", "app.reedark.com")).toBe("//reedark.com/your-companion");
    expect(onSite("/pricing", "app.reedark.com")).toBe("//reedark.com/pricing");
    expect(onSite("/terms", "app.reedark.com")).toBe("//reedark.com/terms");
    expect(onSite("/scriptures", "app.reedark.com")).toBe("/scriptures");
    expect(onSite("/pricing", null)).toBe("/pricing");
  });
});

