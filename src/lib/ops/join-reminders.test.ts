import { describe, expect, it } from "vitest";
import { ESCALATE_AFTER_MS, joinActions, REMIND_AFTER_MS } from "./join-reminders";

const now = Date.parse("2026-12-20T08:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();
const waiting = (age: number, more: Partial<Parameters<typeof joinActions>[0]> = {}) => ({ created_at: ago(age), reminded_at: null, escalated_at: null, adminEmails: 1, ...more });

describe("joinActions", () => {
  it("leaves a new request to the email sent when it was made", () => {
    expect(joinActions(waiting(60 * 60_000), now)).toEqual({ remind: false, escalate: false });
  });
  it("reminds the admins once after two days", () => {
    expect(joinActions(waiting(REMIND_AFTER_MS), now)).toEqual({ remind: true, escalate: false });
    expect(joinActions(waiting(REMIND_AFTER_MS + 1, { reminded_at: ago(1000) }), now)).toEqual({ remind: false, escalate: false });
  });
  it("tells ReedArk once after a week", () => {
    expect(joinActions(waiting(ESCALATE_AFTER_MS, { reminded_at: ago(5 * 86_400_000) }), now)).toEqual({ remind: false, escalate: true });
    expect(joinActions(waiting(ESCALATE_AFTER_MS, { reminded_at: ago(1), escalated_at: ago(1) }), now)).toEqual({ remind: false, escalate: false });
  });
  it("tells ReedArk at once when the church has no admin to email", () => {
    expect(joinActions(waiting(60_000, { adminEmails: 0 }), now)).toEqual({ remind: false, escalate: true });
  });
  it("ignores a request with no date", () => {
    expect(joinActions({ created_at: "", reminded_at: null, escalated_at: null, adminEmails: 1 }, now)).toEqual({ remind: false, escalate: false });
  });
});
