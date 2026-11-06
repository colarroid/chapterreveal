"use client";

import { BookmarkSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Saves a sermon for this person, or takes it back out. Shows the change at once. */
export function SaveButton({ summaryId, userId, saved: initial }: { summaryId: string; userId: string; saved: boolean }) {
  const [saved, setSaved] = useState(initial);

  async function toggle() {
    const next = !saved;
    setSaved(next);
    const table = supabaseBrowser().from("saved_sermons");
    const { error } = next ? await table.insert({ user_id: userId, summary_id: summaryId }) : await table.delete().eq("user_id", userId).eq("summary_id", summaryId);
    if (error) setSaved(!next);
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => void toggle()}
      className={`mt-4 inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${saved ? "bg-ink text-bg" : "border border-ink text-ink"}`}
    >
      <BookmarkSimple size={16} weight={saved ? "fill" : "regular"} />
      {saved ? "Saved" : "Save"}
    </button>
  );
}
