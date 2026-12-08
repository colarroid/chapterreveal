import { describe, expect, it } from "vitest";
import { findings, verdict, type AuthRow } from "./login-alert";

const row = (path: string, code: string, ip: string, n: number): AuthRow => ({ path, code, ip, n, first: "2026-11-15T06:38:35Z", last: "2026-11-15T07:11:08Z" });

describe("login alert", () => {
  it("raises 15 November: a dead sign-in sent again and again, then rate limited", () => {
    const f = findings([row("/token", "over_request_rate_limit", "102.88.169.219", 6769), row("/token", "refresh_token_not_found", "102.88.169.219", 1270), row("/token", "refresh_token_not_found", "63.189.249.208", 29)]);
    expect(f.map((x) => x.key)).toEqual(["limited", "loop|102.88.169.219"]);
    expect(verdict(f)).toMatch(/stuck browser/);
  });

  it("stays quiet for an ordinary hour", () => {
    expect(findings([row("/token", "", "1.2.3.4", 40), row("/token", "invalid_credentials", "1.2.3.4", 3), row("/signup", "", "5.6.7.8", 2)])).toEqual([]);
  });

  it("raises wrong passwords from one address, and calls it an attack", () => {
    const f = findings([row("/token", "invalid_credentials", "9.9.9.9", 12)]);
    expect(f.map((x) => x.key)).toEqual(["passwords|9.9.9.9"]);
    expect(verdict(f)).toMatch(/trying to get in/);
  });

  it("raises many wrong passwords spread over many addresses", () => {
    const rows = Array.from({ length: 10 }, (_, i) => row("/token", "invalid_credentials", `10.0.0.${i}`, 4));
    expect(findings(rows).map((x) => x.key)).toEqual(["passwords"]);
  });

  it("scales its lines to a 15-minute sample of the hour", () => {
    // 5 wrong passwords from one address in 15 minutes: over its line (10 an hour, 3 in 15 minutes), under the overall one (30, so 8).
    const f = findings([row("/token", "invalid_credentials", "9.9.9.9", 5)], 0.25);
    expect(f.map((x) => x.key)).toEqual(["passwords|9.9.9.9"]);
    expect(findings([row("/token", "invalid_credentials", "9.9.9.9", 2)], 0.25)).toEqual([]);
  });
});
