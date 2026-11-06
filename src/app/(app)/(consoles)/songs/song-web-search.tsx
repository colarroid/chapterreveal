"use client";

import { Globe } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { parsePastedLyrics } from "@/lib/songs/paste";
import type { SongFields } from "./song-editor";

/**
 * When a search finds nothing: looks the song up on the internet with Kimi.
 * What comes back opens in the song editor, tidied like pasted lyrics, for the
 * operator to check and save to the church's own library.
 */
export function SongWebSearch({ query, onFound }: { query: string; onFound: (song: SongFields) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function search() {
    setBusy(true);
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
    <div className="mt-3 flex flex-col items-center gap-2">
      <Button size="sm" variant="secondary" loading={busy} disabled={busy} onClick={() => void search()}>
        <Globe size={13} /> Search the web
      </Button>
      {busy && <p className="text-xs text-muted">Searching the web…</p>}
      {problem && <p className="text-xs text-negative">{problem}</p>}
    </div>
  );
}
