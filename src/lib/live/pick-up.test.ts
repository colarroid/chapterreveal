import { describe, expect, it } from "vitest";
import { askBeforePickingUp, lastSignOfLife } from "./pick-up";

const at = (hhmm: string) => `2026-12-23T${hhmm}:00.000Z`;
const ask = (now: string, started: string, ...signs: (string | null | undefined)[]) => askBeforePickingUp(lastSignOfLife(started, ...signs), new Date(at(now)).getTime());

describe("picking a service back up", () => {
  it("carries on by itself after a refresh mid-sermon", () => {
    expect(ask("11:55", at("11:00"), at("11:54"), at("11:40"))).toBe(false);
  });
  it("carries on when verses are being shown by hand, with nothing heard", () => {
    expect(ask("11:55", at("11:00"), null, at("11:53"))).toBe(false);
  });
  it("carries on when it has only just started", () => {
    expect(ask("11:02", at("11:00"), null, undefined)).toBe(false);
  });
  it("asks once it has gone quiet (the test of 2026-12-23)", () => {
    expect(ask("12:10", at("11:50"), at("11:54"), null)).toBe(true);
    expect(ask("11:59", at("11:50"), at("11:54"), null)).toBe(true);
  });
});
