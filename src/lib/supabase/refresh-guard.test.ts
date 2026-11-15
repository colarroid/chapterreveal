import { describe, expect, it } from "vitest";
import { BURST, fingerprint, guardRefreshes, PAUSE_MS, type GuardStore } from "./refresh-guard";

const URL_REFRESH = "https://x.supabase.co/auth/v1/token?grant_type=refresh_token";
const refresh = (token: string): [string, RequestInit] => [URL_REFRESH, { method: "POST", body: JSON.stringify({ refresh_token: token }) }];
const reply = (status: number, error_code?: string) => new Response(JSON.stringify(error_code ? { error_code } : { access_token: "a" }), { status });

/** A pretend Supabase that answers from a list, counting what reaches it. */
function server(answers: (() => Response)[]) {
  const s = { calls: 0, fetch: (async () => answers[Math.min(s.calls++, answers.length - 1)]()) as typeof fetch };
  return s;
}
/** One localStorage shared by "tabs". */
function sharedStore(): GuardStore {
  let v: string | null = null;
  return { get: () => v, set: (x) => void (v = x) };
}

describe("sign-in refresh guard", () => {
  it("never sends a sign-in Supabase said is gone again, from any tab", async () => {
    const supabase = server([() => reply(400, "refresh_token_not_found")]);
    const store = sharedStore();
    const tab1 = guardRefreshes({ fetch: supabase.fetch, store });
    const tab2 = guardRefreshes({ fetch: supabase.fetch, store });
    expect((await tab1(...refresh("dead"))).status).toBe(400);
    // The 15 November loop: the same dead token, over and over, from two tabs.
    for (let i = 0; i < 50; i++) {
      expect((await tab1(...refresh("dead"))).status).toBe(400);
      expect((await tab2(...refresh("dead"))).status).toBe(400);
    }
    expect(supabase.calls).toBe(1);
    // A new sign-in goes through.
    await tab2(...refresh("fresh"));
    expect(supabase.calls).toBe(2);
  });

  it("keeps the sign-in through 'too many requests' and waits a minute, in every tab", async () => {
    let t = 0;
    const supabase = server([() => reply(429), () => reply(200)]);
    const store = sharedStore();
    const tab1 = guardRefreshes({ fetch: supabase.fetch, store, now: () => t });
    const tab2 = guardRefreshes({ fetch: supabase.fetch, store, now: () => t });
    // 503, not 429: the library keeps the sign-in and tries again later.
    expect((await tab1(...refresh("ok"))).status).toBe(503);
    expect((await tab2(...refresh("ok"))).status).toBe(503);
    expect(supabase.calls).toBe(1);
    t = PAUSE_MS + 1;
    expect((await tab2(...refresh("ok"))).status).toBe(200);
    expect(supabase.calls).toBe(2);
  });

  it("lets a tab send only a few refreshes a minute, whatever goes wrong", async () => {
    let t = 0;
    const supabase = server([() => reply(500)]);
    const tab = guardRefreshes({ fetch: supabase.fetch, store: sharedStore(), now: () => t });
    for (let i = 0; i < 100; i++) await tab(...refresh("ok"));
    expect(supabase.calls).toBe(BURST);
    t = 61_000;
    await tab(...refresh("ok"));
    expect(supabase.calls).toBe(BURST + 1);
  });

  it("leaves everything else alone, sign-in with a password included", async () => {
    const supabase = server([() => reply(400, "invalid_credentials")]);
    const tab = guardRefreshes({ fetch: supabase.fetch, store: sharedStore() });
    for (let i = 0; i < 10; i++) await tab("https://x.supabase.co/auth/v1/token?grant_type=password", { method: "POST", body: "{}" });
    for (let i = 0; i < 10; i++) await tab("https://x.supabase.co/rest/v1/songs");
    expect(supabase.calls).toBe(20);
  });

  it("keeps fingerprints, not tokens", async () => {
    const store = sharedStore();
    const tab = guardRefreshes({ fetch: server([() => reply(400, "refresh_token_already_used")]).fetch, store });
    await tab(...refresh("secret-token-value"));
    expect(store.get()).not.toContain("secret-token-value");
    expect(store.get()).toContain(fingerprint("secret-token-value"));
  });
});
