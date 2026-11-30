"use client";

import { Search } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { Kbd } from "@/components/ui";

// The one search box, the same in every console (a verse, a song, a slide):
// 40px tall, 12px corners, the magnifier on the left, 15px words, the "/"
// that focuses it on the right, and room after it for a button (the
// Bible's "show this verse").

export function SearchField({
  label,
  inputRef,
  end,
  shortcut = true,
  flush = false,
  className = "",
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "ref" | "className"> & {
  /** What it searches, for screen readers (the placeholder says it on screen). */
  label: string;
  inputRef?: Ref<HTMLInputElement>;
  /** After the "/" hint: a button in the bar. */
  end?: ReactNode;
  /** Show the "/" key that focuses it (the console must listen for it: focusSearch). */
  shortcut?: boolean;
  /** Inside a box that already draws the field (the Bible's, with its results under it). */
  flush?: boolean;
  className?: string;
}) {
  return (
    <label className={`search-field flex h-10 items-center gap-2 pr-1 pl-3 ${flush ? "" : "inset-field rounded-xl bg-surface-2"} ${className}`}>
      <Search size={17} className="pointer-events-none shrink-0 text-muted" aria-hidden />
      <span className="sr-only">{label}</span>
      <input
        ref={inputRef}
        type="search"
        autoComplete="off"
        spellCheck={false}
        {...input}
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:appearance-none"
      />
      {shortcut && (
        <span className="hidden pr-2 sm:inline-flex">
          <Kbd>/</Kbd>
        </span>
      )}
      {end}
    </label>
  );
}

/**
 * The "/" key, in a console's own keyboard handler: puts the cursor in its
 * search box. True when it did (the key is then the console's, not the page's).
 */
export function focusSearch(e: KeyboardEvent, box: HTMLInputElement | null | undefined): boolean {
  if (e.key !== "/" || !box) return false;
  e.preventDefault();
  box.focus();
  box.select();
  return true;
}
