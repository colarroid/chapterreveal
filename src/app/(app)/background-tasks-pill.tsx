"use client";

import { CircleAlert, CircleCheck, LoaderCircle, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { backgroundTasks, type Task } from "@/lib/background-tasks";
import { Docked } from "@/components/notice-dock";

// Work going on out of sight (lib/background-tasks.ts): an import in Slides
// while the operator is in Scriptures, a background uploading after the
// Design window closed. One quiet line in the notices' dock at the bottom
// (components/notice-dock), above them: how far, then how it ended. Nothing while the task's own
// progress is on the screen. An import or upload can be stopped from it (Cancel).

/** A finished one stays this long, then goes. */
const DONE_MS = 10_000;

export function BackgroundTasksPill() {
  const tasks = useSyncExternalStore(backgroundTasks.subscribe, backgroundTasks.get, () => [] as readonly Task[]);
  const shown = tasks.filter((t) => !backgroundTasks.inView(t.owner));
  // Finished ones go by themselves.
  const finished = tasks.filter((t) => t.state !== "running").map((t) => t.id).join(",");
  useEffect(() => {
    if (!finished) return;
    const ids = finished.split(",").map(Number);
    const t = setTimeout(() => ids.forEach((id) => backgroundTasks.dismiss(id)), DONE_MS);
    return () => clearTimeout(t);
  }, [finished]);
  if (!shown.length) return null;
  return (
    // Above the notices in the dock (newest notice nearest the bottom).
    <Docked className="order-last flex-col items-center gap-2">
      {shown.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-[min(26rem,calc(100vw-120px))] items-center gap-2 rounded-full bg-menu py-1.5 pr-1.5 pl-3 text-[13px] text-ink shadow-pop ring-1 ring-line-strong">
          {t.state === "running" ? (
            <LoaderCircle size={14} className="shrink-0 animate-spin text-muted" aria-hidden />
          ) : t.state === "done" ? (
            <CircleCheck size={14} className="shrink-0 text-accent" aria-hidden />
          ) : (
            <CircleAlert size={14} className="shrink-0 text-negative-ink" aria-hidden />
          )}
          <span className="min-w-0 truncate">{t.state === "running" ? t.label : t.note}</span>
          {t.state === "running" && t.progress !== null && <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">{Math.round(t.progress * 100)}%</span>}
          {t.state === "done" && t.open && (
            <button
              type="button"
              onClick={() => {
                // Between consoles: they're all loaded, so just the address (as the sidebar does).
                window.history.pushState(null, "", t.open);
                backgroundTasks.dismiss(t.id);
              }}
              className="shrink-0 rounded-full bg-surface-3 px-2.5 py-1 font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase hover:bg-ink/15"
            >
              Open
            </button>
          )}
          {t.state === "running" && t.stoppable ? (
            <button
              type="button"
              onClick={() => backgroundTasks.cancel(t.id)}
              className="shrink-0 rounded-full bg-surface-3 px-2.5 py-1 font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase hover:bg-ink/15"
            >
              Cancel
            </button>
          ) : t.state !== "running" ? (
            <button type="button" aria-label="Dismiss" onClick={() => backgroundTasks.dismiss(t.id)} className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink">
              <X size={13} />
            </button>
          ) : (
            <span className="w-1.5" />
          )}
        </div>
      ))}
    </Docked>
  );
}
