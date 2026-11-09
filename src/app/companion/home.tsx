"use client";

import { ScrollText, Search, SearchX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/ui";
import { matchesSermon } from "@/lib/member-search";
import { Greeting } from "./greeting";
import { EmptyArt, SermonsArt } from "./empty-art";
import { Empty, SermonCards, type MemberSermon, type SaveCounts } from "./sermon-card";

// A member's home, laid out like a jobs app's: a black greeting across the top,
// then the sermons as bordered cards, newest first. The search at the top right
// opens a box under the greeting and narrows the sermons as they type.
export function MemberHome({ firstName, churches, sermons, saves }: { firstName: string; churches: { id: string; name: string }[]; sermons: MemberSermon[]; saves: SaveCounts }) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  // One church's sermons, or all of them; only offered when they've joined more than one.
  const [only, setOnly] = useState<string | null>(null);
  const tabs = churches.length > 1;
  const showing = tabs && only && churches.some((c) => c.id === only) ? only : null;
  const box = useRef<HTMLInputElement>(null);
  const church = churches.length === 1 ? churches[0].name : "your church";
  const inChurch = showing ? sermons.filter((s) => s.church_id === showing) : sermons;
  const shown = searching ? inChurch.filter((s) => matchesSermon(s, query)) : inChurch;

  useEffect(() => {
    if (searching) box.current?.focus();
  }, [searching]);

  function close() {
    setSearching(false);
    setQuery("");
  }

  return (
    <>
      <header className="bg-black px-4 pt-4 pb-6 text-white">
        <div className="mx-auto w-full max-w-2xl">
          <div className="flex h-10 items-center justify-between gap-3">
            <Logo href="/companion" variant="header" white className="h-[20.4px]" />
            {sermons.length > 0 && (
              <button
                type="button"
                aria-label={searching ? "Close search" : "Search sermons"}
                aria-expanded={searching}
                onClick={() => (searching ? close() : setSearching(true))}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/12 transition-colors hover:bg-white/20"
              >
                {searching ? <X size={18} aria-hidden /> : <Search size={18} aria-hidden />}
              </button>
            )}
          </div>
          <h1 className="mt-4 text-2xl font-bold">
            <Greeting name={firstName} />
          </h1>
          <p className="mt-1 text-[15px] leading-snug text-white/80">{churches.length ? `Here's what's been preached at ${church}.` : "Join your church to read its sermons."}</p>
          {searching && (
            <label className="relative mt-4 block">
              <span className="sr-only">Search sermons</span>
              <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[#5e5e5e]" aria-hidden />
              {/* 16px, or a phone zooms the page in when it's tapped. */}
              <input
                ref={box}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                }}
                placeholder="Title, preacher or topic"
                enterKeyHint="search"
                className="h-11 w-full rounded-lg bg-white pr-3 pl-10 text-[16px] text-[#121212] outline-none placeholder:text-[#8b8b8b] [&::-webkit-search-cancel-button]:appearance-none"
              />
            </label>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-10">
        <h2 className="text-xl font-bold">{query.trim() ? "Results" : "Sermons"}</h2>
        {tabs && (
          <div role="tablist" aria-label="Churches" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {[{ id: null as string | null, name: "All" }, ...churches].map((c) => {
              const on = showing === c.id;
              return (
                <button
                  key={c.id ?? "all"}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setOnly(c.id)}
                  className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${on ? "bg-black text-white" : "bg-surface-2 text-ink hover:bg-surface-3"}`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}
        {!churches.length ? (
          <Empty icon={ScrollText} title="You haven't joined a church yet" line="Scan your church's QR code, or open the link it shared, to join." />
        ) : !sermons.length ? (
          <EmptyArt art={<SermonsArt />} title="No sermons yet" line="Sermons appear here once your church has approved them." />
        ) : !shown.length ? (
          searching && query.trim() ? (
            <Empty icon={SearchX} title="No sermons match" line="Try a different word, or part of the title." />
          ) : (
            <EmptyArt art={<SermonsArt />} title="No sermons yet" line="This church's sermons appear here once it has approved them." />
          )
        ) : (
          <SermonCards sermons={shown} showChurch={tabs && !showing} saves={saves} />
        )}
      </main>
    </>
  );
}
