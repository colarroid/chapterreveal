"use client";

import { Globe } from "lucide-react";
import { useState } from "react";
import { AiStatus, type AiStep } from "@/components/ai-status";
import { Button } from "@/components/ui";
import { parsePastedLyrics } from "@/lib/songs/paste";
import type { SongFields } from "./song-editor";

/**
 * When a search finds nothing: looks the song up on the internet with Kimi.
 * What comes back opens in the song editor, tidied like pasted lyrics, for the
 * operator to check and save to the church's own library.
 */
// What a web search really does, in order (lib/songs/web-search.ts).
const STEPS: AiStep[] = [
  { label: "Searching the web", at: 0 },
  { label: "Opening lyrics pages", at: 3 },
  { label: "Picking out the lyrics", at: 7 },
  { label: "Putting it into slides", at: 13 },
  { label: "Still looking", at: 22 },
];

export function SongWebSearch({ query, hint, onFound }: { query: string; /** Shown until the search starts ("No songs match…"). */ hint?: string; onFound: (song: SongFields) => void }) {
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [problem, setProblem] = useState("");

  async function search() {
    setBusy(true);
    setStarted(true);
    setProblem("");
    const res = await fetch("/api/songs/web-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { title?: string; author?: string; lyrics?: string; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !data?.lyrics) {
      setProblem(data?.error ?? "Couldn't reach ReedArk just now.");
      return;
    }
    const pasted = parsePastedLyrics(data.lyrics);
    if (!pasted.slides.length) {
      setProblem("Couldn't find that song online. Try the title with the artist, or paste the lyrics yourself.");
      return;
    }
    onFound({ title: data.title || pasted.title || "", author: data.author || pasted.author || "", copyright: "", ccli_number: "", slides: pasted.slides });
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {hint && !started && <p>{hint}</p>}
      {/* While it runs, the AI's status takes the button's place. */}
      {busy ? (
        <span className="mt-1 inline-flex h-8 items-center rounded-full bg-surface-2 px-4">
          <AiStatus steps={STEPS} />
        </span>
      ) : (
        <Button size="sm" variant="secondary" className="mt-1" onClick={() => void search()}>
          <Globe size={13} /> Find it online
        </Button>
      )}
      {problem && <p className="text-xs text-negative-ink">{problem}</p>}
    </div>
  );
}
