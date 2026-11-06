"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GenderPicker, type Gender } from "@/components/gender-picker";
import { Button, Notice } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Saves it for every church they joined. */
function useSaveGender() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  async function save(gender: Gender, done: string) {
    setBusy(true);
    setNote(null);
    const { error } = await supabaseBrowser().rpc("set_my_gender", { p_gender: gender });
    setBusy(false);
    setNote(error ? { tone: "error", text: error.message } : { tone: "ok", text: done });
    if (!error) router.refresh();
  }
  return { busy, note, save };
}

// Members who joined before gender was asked for give it once, at their next
// visit. Their church's messages to men or women only depend on it.
export function GenderPrompt() {
  const [gender, setGender] = useState<Gender | "">("");
  const { busy, note, save } = useSaveGender();
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl bg-bg p-5 shadow-pop"
        onSubmit={(e) => {
          e.preventDefault();
          if (gender) void save(gender, "Saved.");
        }}
      >
        <div>
          <h2 className="text-lg font-bold">One quick question</h2>
          <p className="mt-1 text-sm leading-snug text-muted">Your church can send messages to everyone, or to men or women only. This makes sure you get the right ones.</p>
        </div>
        {note?.tone === "error" && <Notice tone="error">{note.text}</Notice>}
        <GenderPicker value={gender} onChange={setGender} />
        <Button type="submit" className="w-full" loading={busy} disabled={busy || !gender}>
          Continue
        </Button>
      </form>
    </div>
  );
}

/** In a member's settings, to change it. */
export function GenderSetting({ initial }: { initial: Gender | "" }) {
  const [gender, setGender] = useState<Gender | "">(initial);
  const { busy, note, save } = useSaveGender();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (gender) void save(gender, "Saved.");
      }}
    >
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      <GenderPicker value={gender} onChange={setGender} />
      <Button size="sm" variant="secondary" type="submit" loading={busy} disabled={busy || !gender || gender === initial}>
        Save
      </Button>
    </form>
  );
}
