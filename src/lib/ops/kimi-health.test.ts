import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const sendEmail = vi.fn<(to: string[], email: { subject: string; text: string }) => Promise<void>>(async () => {});
vi.mock("@/lib/summary/send", () => ({ sendEmail }));

/** The one row of ops_state, with the same "only if it hasn't changed" update as the real one. */
let row: { value: Record<string, unknown>; updated_at: string } | null = null;
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row && { ...row } }) }) }),
      insert: (r: NonNullable<typeof row>) => ({ select: async () => (row ? { data: null, error: { code: "23505" } } : ((row = r), { data: [{}], error: null })) }),
      update: (r: NonNullable<typeof row>) => ({ eq: () => ({ eq: (_: string, was: string) => ({ select: async () => (row?.updated_at === was ? ((row = r), { data: [{}], error: null }) : { data: [], error: null }) }) }) }),
    }),
  }),
}));

const { checkKimi, handleKimiFailure, kimiTrouble } = await import("./kimi-health");

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const offers = (...ids: string[]) => json({ data: ids.map((id) => ({ id })) });

describe("Kimi's health", () => {
  let now = 1_800_000_000_000;
  beforeEach(() => {
    row = null;
    sendEmail.mockClear();
    vi.spyOn(Date, "now").mockImplementation(() => (now += 1000));
    for (const [k, v] of Object.entries({ MOONSHOT_API_KEY: "k", NEXT_PUBLIC_SUPABASE_URL: "http://db", SUPABASE_SERVICE_ROLE_KEY: "s", RESEND_API_KEY: "r", LOGIN_ALERT_TO: "owner@example.com", KIMI_SUMMARY_MODEL: "", KIMI_SEARCH_MODEL: "" })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads what a failure means", () => {
    expect(kimiTrouble(404, '{"error":{"message":"Not found the model kimi-k2.6 or Permission denied"}}')).toBe("model");
    expect(kimiTrouble(429, "suspended due to insufficient balance")).toBe("credit");
    expect(kimiTrouble(401, "Invalid Authentication")).toBe("key");
    expect(kimiTrouble(429, "rate limit")).toBeNull();
    expect(kimiTrouble(500, "")).toBe("silent");
    expect(kimiTrouble(null)).toBe("silent");
  });

  it("emails at once when the model is withdrawn, naming what's offered, then not again for hours", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => offers("kimi-k9")));
    await handleKimiFailure("model");
    await handleKimiFailure("model");
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toEqual(["owner@example.com"]);
    expect(sendEmail.mock.calls[0][1].subject).toContain("withdrawn");
    expect(sendEmail.mock.calls[0][1].text).toContain("kimi-k9");
    now += 7 * 60 * 60_000;
    await handleKimiFailure("model");
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it("sends one email when many calls fail in the same moment", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => offers()));
    row = { value: {}, updated_at: "before" };
    await Promise.all(Array.from({ length: 6 }, () => handleKimiFailure("credit")));
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("says it isn't answering only after three failures and a failed test question", async () => {
    const fetch = vi.fn(async () => json({}, 500));
    vi.stubGlobal("fetch", fetch);
    await handleKimiFailure("silent");
    await handleKimiFailure("silent");
    expect(fetch).not.toHaveBeenCalled();
    await handleKimiFailure("silent");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][1].subject).toContain("isn't answering");
  });

  it("says nothing when the test question is answered: only a slow moment", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ choices: [] })));
    for (let i = 0; i < 5; i++) await handleKimiFailure("silent");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("failures far apart never add up", async () => {
    const fetch = vi.fn(async () => json({}, 500));
    vi.stubGlobal("fetch", fetch);
    for (let i = 0; i < 5; i++) {
      await handleKimiFailure("silent");
      now += 11 * 60_000;
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("the hourly look finds a withdrawn model before any service does, and is quiet when all is well", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => offers("kimi-k3.2-flash", "kimi-k3")));
    await checkKimi();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(row!.value).toMatchObject({ found: "ok" });
    vi.stubGlobal("fetch", vi.fn(async () => offers("kimi-k9")));
    await checkKimi();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(row!.value).toMatchObject({ found: "model" });
  });
});
