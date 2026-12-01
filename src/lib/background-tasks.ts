"use client";

// Work that carries on while the operator does something else: a
// presentation importing in Slides while they go back to Scriptures, a
// background uploading after the Design window is closed. The work itself
// was never stopped by moving away (the consoles all stay loaded:
// workspace.tsx); this is how the rest of the app sees it, so a quiet pill
// (background-tasks-pill.tsx) can say how far it's got and how it ended
// while its own progress is out of sight.

export type TaskState = "running" | "done" | "failed";

export interface Task {
  id: number;
  /** Where its own progress shows ("slides", "design"): while that's in view, the pill leaves it alone. */
  owner: string;
  /** What's happening, for the pill: "Importing presentation", "Uploading background 2 of 3". */
  label: string;
  /** 0 to 1, when known. */
  progress: number | null;
  state: TaskState;
  /** How it ended, in a line: "12 slides imported.", or what went wrong. */
  note: string;
  /** Where to see the result (a console's path), if anywhere. */
  open?: string;
  /** Can be stopped from the pill (the work listens to its handle's `signal`). */
  stoppable: boolean;
}

/** Thrown by work that was stopped (the pill's Cancel): not an error to show. */
export class Cancelled extends Error {
  constructor() {
    super("Cancelled");
  }
}
/** Throws Cancelled if the work was stopped: between its steps. */
export function stopIfCancelled(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw new Cancelled();
}

let tasks: readonly Task[] = [];
let nextId = 1;
const shown = new Map<string, number>();
const stops = new Map<number, AbortController>();
const watchers = new Set<() => void>();
const changed = () => {
  for (const w of watchers) w();
};
const update = (id: number, patch: Partial<Task>) => {
  tasks = tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
  changed();
};

export const backgroundTasks = {
  get: () => tasks,
  subscribe(fn: () => void) {
    watchers.add(fn);
    return () => void watchers.delete(fn);
  },
  /** Whether a task's own progress is on the screen now. */
  inView: (owner: string) => (shown.get(owner) ?? 0) > 0,
  /** Takes a finished task off the pill. */
  dismiss(id: number) {
    stops.delete(id);
    tasks = tasks.filter((t) => t.id !== id);
    changed();
  },
  /** Stops a running task (its work sees its signal) and takes it off the pill: what it had finished stays. */
  cancel(id: number) {
    stops.get(id)?.abort();
    backgroundTasks.dismiss(id);
  },
};

/**
 * Starts a task; the handle moves it on and ends it. `stoppable`: the pill
 * offers Cancel, which aborts `signal` (the work stops at its next step, or
 * its upload is cut off) and takes the task away.
 */
export function startTask(owner: string, label: string, open?: string, stoppable = false) {
  const id = nextId++;
  const stop = new AbortController();
  stops.set(id, stop);
  tasks = [...tasks.filter((t) => t.state === "running"), { id, owner, label, progress: null, state: "running", note: "", open, stoppable }];
  changed();
  const end = (patch: Partial<Task>) => {
    stops.delete(id);
    update(id, patch);
  };
  return {
    id,
    signal: stop.signal,
    progress: (progress: number | null, label?: string) => update(id, { progress, ...(label && { label }) }),
    done: (note: string) => end({ state: "done", note, progress: 1 }),
    failed: (note: string) => end({ state: "failed", note }),
  };
}
export type TaskHandle = ReturnType<typeof startTask>;

/** While `on`, the owner's own progress is on the screen (an open import panel, the Design window). */
export function showingTasks(owner: string, on: boolean) {
  if (!on) return () => {};
  shown.set(owner, (shown.get(owner) ?? 0) + 1);
  changed();
  return () => {
    shown.set(owner, (shown.get(owner) ?? 1) - 1);
    changed();
  };
}
