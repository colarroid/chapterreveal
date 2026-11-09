"use client";

import { BookmarkSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Saves a sermon for this person, or takes it back out. Shows the change at
 * once. How many people saved it sits inside the button, after a divider;
 * hidden until more than one has (one is often just this person).
 */
export function SaveButton({ summaryId, userId, saved: initial, saves = 0 }: { summaryId: string; userId: string; saved: boolean; saves?: number }) {
  const [saved, setSaved] = useState(initial);
  // Everyone else's saves, plus this person's as it is now.
  const count = saves - (initial ? 1 : 0) + (saved ? 1 : 0);

  async function toggle() {
    const next = !saved;
    setSaved(next);
    const table = supabaseBrowser().from("saved_sermons");
    const { error } = next ? await table.insert({ user_id: userId, summary_id: summaryId }) : await table.delete().eq("user_id", userId).eq("summary_id", summaryId);
    if (error) setSaved(!next);
  }

  const shown = count > 1;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={shown ? `${saved ? "Saved" : "Save"}, saved by ${count} people` : undefined}
      onClick={() => void toggle()}
      className={`mt-4 inline-flex h-10 items-center rounded-full pr-4 pl-4 text-sm font-semibold transition-colors ${saved ? "bg-ink text-bg" : "border border-ink text-ink"}`}
    >
      <BookmarkSimple size={16} weight={saved ? "fill" : "regular"} />
      <span className="ml-1.5">{saved ? "Saved" : "Save"}</span>
      {shown && (
        <>
          <span aria-hidden className={`mx-3 h-4 w-px ${saved ? "bg-bg/30" : "bg-ink/25"}`} />
          <span className="tabular-nums">{count.toLocaleString()}</span>
        </>
      )}
    </button>
  );
}
