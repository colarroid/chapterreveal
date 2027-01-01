import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ops/kimi-health", async (actual) => ({ ...(await actual<typeof import("@/lib/ops/kimi-health")>()), noteKimiFailure: vi.fn() }));

const { askKimiRetry, OUT_OF_CREDIT } = await import("./sermon");

const reply = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const answer = (json: unknown) => reply(200, { choices: [{ message: { content: JSON.stringify(json) } }] });

describe("askKimiRetry", () => {
  beforeEach(() => {
    process.env.MOONSHOT_API_KEY = "test";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks again when Kimi is busy, and takes the answer", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(429, { error: { message: "request reached organization RPM rate limit" } })).mockResolvedValueOnce(answer({ point: true }));
    vi.stubGlobal("fetch", fetch);
    const got = await askKimiRetry("system", "user", { withinMs: 10_000 });
    expect(got).toEqual({ ok: true, json: { point: true } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("never asks again when the account is out of credit", async () => {
    const fetch = vi.fn().mockResolvedValue(reply(429, { error: { message: "Your account is suspended due to insufficient balance, please recharge your account", type: "exceeded_current_quota_error" } }));
    vi.stubGlobal("fetch", fetch);
    const got = await askKimiRetry("system", "user", { withinMs: 10_000 });
    expect(got).toEqual({ ok: false, why: OUT_OF_CREDIT });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("never asks again when the model has been withdrawn", async () => {
    const fetch = vi.fn().mockResolvedValue(reply(404, { error: { message: "Not found the model kimi-k2.6 or Permission denied", type: "resource_not_found_error" } }));
    vi.stubGlobal("fetch", fetch);
    const got = await askKimiRetry("system", "user", { withinMs: 10_000 });
    expect(got).toEqual({ ok: false, why: "Kimi answered 404" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up after three tries", async () => {
    const fetch = vi.fn().mockResolvedValue(reply(500, "busy"));
    vi.stubGlobal("fetch", fetch);
    const got = await askKimiRetry("system", "user", { withinMs: 20_000 });
    expect(got.ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
