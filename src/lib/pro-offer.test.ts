import { describe, expect, it } from "vitest";
import { claimChat, OFFER_AGAIN_MS, offerPutAway, readClaim } from "./pro-offer";

const form = { firstName: " Ada ", lastName: "Obi", phone: "0801 234 5678", churchName: "Hope Chapel", country: "NG", region: "Lagos", street: "12 Admiralty Way" };

describe("the 3 months free offer", () => {
  it("stays away for a week after Not now, then comes back", () => {
    const now = 1_800_000_000_000;
    expect(offerPutAway(null, now)).toBe(false);
    expect(offerPutAway("nonsense", now)).toBe(false);
    expect(offerPutAway(String(now - 1000), now)).toBe(true);
    expect(offerPutAway(String(now - OFFER_AGAIN_MS), now)).toBe(false);
  });

  it("gives a number typed the local way its country's code, so WhatsApp finds it", () => {
    expect(readClaim(form).phone).toBe("+234 801 234 5678");
    expect(readClaim({ ...form, phone: "+1 555 010 0000" }).phone).toBe("+1 555 010 0000");
    expect(claimChat(readClaim(form))).toMatch(/^https:\/\/wa\.me\/2348012345678\?text=Hello%20Ada/);
  });

  it("takes text only, trimmed and no longer than the database holds", () => {
    expect(readClaim(form).firstName).toBe("Ada");
    expect(readClaim({ ...form, street: "a".repeat(900) }).street).toHaveLength(200);
    expect(readClaim({ firstName: { a: 1 }, phone: 5 })).toEqual({ firstName: "", lastName: "", phone: "", churchName: "", country: "", region: "", street: "" });
    expect(readClaim(null).churchName).toBe("");
  });
});
