"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

// The day's scriptures (scripture_plans, migration 0083; lib/scripture/plan.ts),
// kept for the church so every computer has them: read when the console opens,
// when it's looked at again and every minute, saved on each change.

/** Today on this computer, as the plan's day ("2026-11-19"). */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const RELOAD_MS = 60_000;
export const MAX_PLAN = 30;

export function useScripturePlan(churchId: string, userId: string) {
  const [refs, setRefs] = useState<string[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: e } = await supabaseBrowser().from("scripture_plans").select("refs").eq("church_id", churchId).eq("day", today()).maybeSingle();
    // No connection: keep what's here.
    if (e) return;
    const list = Array.isArray(data?.refs) ? (data.refs as unknown[]).filter((r): r is string => typeof r === "string") : [];
    setRefs(list);
  }, [churchId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the church's list, read from the database
    void load();
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    const t = setInterval(() => void load(), RELOAD_MS);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      clearInterval(t);
    };
  }, [load]);

  const save = useCallback(
    async (next: string[]) => {
      setRefs(next);
      setError("");
      const { error: e } = await supabaseBrowser()
        .from("scripture_plans")
        .upsert({ church_id: churchId, day: today(), refs: next.slice(0, MAX_PLAN), updated_by: userId, updated_at: new Date().toISOString() });
      if (e) setError("Couldn't save today's scriptures. Check the connection.");
    },
    [churchId, userId],
  );

  return { refs, save, error };
}
