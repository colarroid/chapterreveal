import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ScreenSender } from "./screen";

// A stand-in for Supabase: like the real client, the same topic gives back
// the same channel until it's removed.
function fakeSupabase() {
  const open = new Map<string, { topic: string; removed: boolean; send: ReturnType<typeof vi.fn>; on: () => unknown; subscribe: (cb: (s: string) => void) => unknown }>();
  const supabase = {
    channel(topic: string) {
      let ch = open.get(topic);
      if (!ch) {
        const c = { topic, removed: false, send: vi.fn(async () => "ok"), on: () => c, subscribe: (cb: (s: string) => void) => (cb("SUBSCRIBED"), c) };
        ch = c;
        open.set(topic, c);
      }
      return ch;
    },
    removeChannel: vi.fn(async (ch: { topic: string; removed: boolean }) => {
      ch.removed = true;
      open.delete(ch.topic);
    }),
    realtime: { setAuth: async () => {} },
    rpc: async () => ({ data: null }),
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
  };
  return { supabase: supabase as unknown as SupabaseClient, open };
}

vi.stubGlobal("window", new EventTarget());

describe("consoles sharing a screen's channel", () => {
  it("keeps it open for the others when one console closes", async () => {
    const { supabase, open } = fakeSupabase();
    const scripture = new ScreenSender(supabase, "church", "tok");
    const songs = new ScreenSender(supabase, "church", "tok");
    await Promise.resolve();
    const ch = open.get("screen:tok")!;
    songs.close();
    expect(ch.removed).toBe(false);
    await scripture.show({ label: "John 3:16", lines: [{ verse: 16, text: "For God so loved" }], translation: "KJV" });
    expect(ch.send).toHaveBeenCalled();
    scripture.close();
    expect(ch.removed).toBe(true);
  });
});

describe("the points link", () => {
  const slide = { kind: "text" as const, point: true, label: "Point 2", lines: [{ verse: 0, text: "Faith speaks before it sees" }], translation: "" };
  const sent = (ch: { send: ReturnType<typeof vi.fn> }) => ch.send.mock.calls.map(([m]) => m as { event: string; payload: { slide: unknown } }).filter((m) => m.event === "points");

  it("puts a point up and takes it off without touching the main screen", async () => {
    const { supabase, open } = fakeSupabase();
    const console1 = new ScreenSender(supabase, "church", "pts");
    await Promise.resolve();
    const ch = open.get("screen:pts")!;
    console1.points(null);
    expect(sent(ch)).toHaveLength(0);
    console1.points(slide);
    console1.points(null);
    console1.points(null);
    expect(sent(ch).map((m) => !!m.payload.slide)).toEqual([true, false]);
    expect(ch.send.mock.calls.some(([m]) => (m as { event: string }).event === "show")).toBe(false);
    console1.close();
  });

  it("leaves another computer's point alone", async () => {
    const { supabase, open } = fakeSupabase();
    const mine = new ScreenSender(supabase, "church", "pts2");
    const taken = vi.fn();
    mine.onPointsTaken = taken;
    await Promise.resolve();
    mine.points(slide);
    mine.heardPoints({ type: "points", id: "x", at: Date.now(), slide, from: "another laptop" });
    expect(taken).toHaveBeenCalledOnce();
    mine.points(null);
    expect(sent(open.get("screen:pts2")!)).toHaveLength(1);
    mine.close();
  });
});
