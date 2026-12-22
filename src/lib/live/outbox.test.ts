import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// The outbox runs in the browser: give it the little it needs of one.
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

/** A Supabase stand-in whose upsert refuses any row whose `bad` is true (a Postgres error code), and records every call. */
function fakeSupabase() {
  const calls: Record<string, unknown>[][] = [];
  const supabase = {
    from: () => ({
      upsert: async (rows: Record<string, unknown>[]) => {
        calls.push(rows);
        return rows.some((r) => r.bad) ? { error: { code: "23503", message: "violates foreign key" } } : { error: null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  } as unknown as SupabaseClient;
  return { supabase, calls };
}

describe("outbox", () => {
  it("sends the good rows of a batch the database refused, and keeps only the bad one", async () => {
    const { Outbox } = await import("./outbox");
    const { supabase, calls } = fakeSupabase();
    // Queued from an earlier session, so all three go in one batch.
    store.set(
      "scripture.outbox",
      JSON.stringify([
        { table: "transcript_segments", row: { service_id: "a", seq: 1, text: "good" } },
        { table: "transcript_segments", row: { service_id: "gone", seq: 1, text: "bad", bad: true } },
        { table: "transcript_segments", row: { service_id: "a", seq: 2, text: "good too" } },
      ]),
    );
    const ob = new Outbox(supabase); // sends what was queued straight away
    // The batch, then each row on its own.
    await vi.waitFor(() => expect(calls).toHaveLength(4));
    expect(calls[0]).toHaveLength(3);
    expect(calls.slice(1).map((c) => c.length)).toEqual([1, 1, 1]);
    expect(ob.pending).toBe(1);
    expect(JSON.parse(store.get("scripture.outbox")!)[0].row.text).toBe("bad");
    ob.close();
  });

  it("drops a row the database keeps refusing, but never one that failed for lack of a connection", async () => {
    const { Outbox } = await import("./outbox");
    let online = false;
    const supabase = {
      from: () => ({ upsert: async () => (online ? { error: { code: "23503", message: "refused" } } : { error: { message: "Failed to fetch" } }) }),
    } as unknown as SupabaseClient;
    const ob = new Outbox(supabase);
    ob.add("verses_shown", { client_id: "x" });
    for (let i = 0; i < 40; i++) await ob.flush();
    expect(ob.pending).toBe(1);
    online = true;
    for (let i = 0; i < 30; i++) await ob.flush();
    expect(ob.pending).toBe(0);
    ob.close();
  });

  describe("lines heard on this computer, held until they're heard again", () => {
    const row = (seq: number, text: string) => ({ service_id: "a", seq, start_ms: seq * 1000, end_ms: seq * 1000 + 900, text });
    const make = async () => {
      const { Outbox } = await import("./outbox");
      const { supabase, calls } = fakeSupabase();
      const ob = new Outbox(supabase);
      const saved = () => calls.flat().filter((r) => "text" in r).map((r) => [r.seq, r.text]);
      return { ob, saved, calls };
    };

    it("aren't sent while held; the better words go in their places, in order", async () => {
      const { ob, saved, calls } = await make();
      ob.hold(row(1, "osseus ten twelve"), 10_000);
      ob.hold(row(2, "I'm a man"), 14_000);
      ob.hold(row(3, "look 179"), 20_000);
      ob.add("transcript_segments", row(4, "said since"));
      expect(ob.pending).toBe(1);
      await vi.waitFor(() => expect(saved()).toEqual([[4, "said since"]]));
      const lines = [{ text: "and verse seventy nine", at: 21_000 }, { text: "Hosea ten twelve", at: 9_800 }, { text: "Luke one", at: 19_500 }];
      expect(ob.settle("a", 9_000, 22_000, lines)).toBe(true);
      await vi.waitFor(() => expect(saved().slice(1)).toEqual([[1, "Hosea ten twelve"], [3, "Luke one and verse seventy nine"]]));
      expect(calls.flat().find((r) => r.seq === 1)!.start_ms).toBe(800);
      expect(ob.pending).toBe(0);
      ob.close();
    });

    it("not heard again: sent as they are; another service's or another stretch's stay held", async () => {
      const { ob, saved } = await make();
      ob.hold(row(1, "first gap"), 10_000);
      ob.hold(row(2, "second gap"), 90_000);
      expect(ob.settle("b", 0, Infinity, null)).toBe(false);
      ob.settle("a", 9_000, 12_000, null);
      await vi.waitFor(() => expect(saved()).toEqual([[1, "first gap"]]));
      ob.settle("a", 0, Infinity, null);
      await vi.waitFor(() => expect(saved()).toEqual([[1, "first gap"], [2, "second gap"]]));
      ob.close();
    });

    it("the page closed meanwhile: sent when it opens again, nothing lost", async () => {
      const first = await make();
      first.ob.hold(row(1, "heard here"), 10_000);
      first.ob.close();
      const second = await make();
      await vi.waitFor(() => expect(second.saved()).toEqual([[1, "heard here"]]));
      second.ob.close();
    });

    it("a slow computer finishing a line late: dropped if it was heard again, saved if not", async () => {
      const { RoughLines } = await import("./rough-lines");
      const { ob, saved } = await make();
      const r = new RoughLines(ob, "a");
      // Nothing of this computer's there yet: the lines heard again are given back, to be saved.
      expect(r.settle(1_000, 5_000, [{ text: "better", at: 2_000 }])).toEqual([{ text: "better", at: 2_000 }]);
      r.add(row(1, "late and rough"), 3_000);
      r.settle(10_000, 15_000, null);
      r.add(row(2, "late, all there is"), 12_000);
      await vi.waitFor(() => expect(saved()).toEqual([[2, "late, all there is"]]));
      ob.close();
    });
  });
});
