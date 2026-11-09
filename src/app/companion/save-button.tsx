"use client";

import { BookmarkSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Saves a sermon for this person, or takes it back out. Shows the change at
 * once, and beside it how many people saved the sermon (hidden at none).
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

  return (
    <div className="mt-4 flex items-center gap-3">
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => void toggle()}
        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${saved ? "bg-ink text-bg" : "border border-ink text-ink"}`}
      >
        <BookmarkSimple size={16} weight={saved ? "fill" : "regular"} />
        {saved ? "Saved" : "Save"}
      </button>
      {count > 0 && (
        <span className="text-sm text-muted tabular-nums">
          Saved by <span className="font-semibold text-ink">{count.toLocaleString()}</span> {count === 1 ? "person" : "people"}
        </span>
      )}
    </div>
  );
}
