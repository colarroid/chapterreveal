"use client";

// A round icon button on the Slides toolbars, its name on hover.

import { type ReactNode } from "react";
import { Tooltip } from "@/components/motion";

/** One icon in a slide's toolbar, named on hover (and to screen readers). */
export function ToolbarButton({ label, danger = false, disabled, onClick, children }: { label: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={`grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-bg hover:text-ink hover:shadow-card active:scale-[0.94] disabled:pointer-events-none disabled:opacity-40 ${danger ? "hover:text-negative-ink" : ""}`}
      >
        {children}
      </button>
    </Tooltip>
  );
}
