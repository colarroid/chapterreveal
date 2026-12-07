"use client";

// The timer and text slide editors.

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button, IconButton, Notice } from "@/components/ui";
import { DEFAULT_TIMER, parseTimer, type TimerKind, type TimerSettings } from "@/lib/slides/timer";
import { SavedSlide } from "./saved-slides";

/** A countdown (to a time, or for so many minutes) or a clock, with its words. */
export function TimerEditor({
  existing,
  onCancel,
  onSave,
}: {
  existing: SavedSlide | null;
  onCancel: () => void;
  onSave: (kind: TimerKind, title: string, t: TimerSettings) => Promise<string | void>;
}) {
  const [kind, setKind] = useState<TimerKind>(existing?.kind === "clock" ? "clock" : "countdown");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [t, setT] = useState<TimerSettings>(() => (existing ? parseTimer(existing.body) : DEFAULT_TIMER));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pill = (on: boolean) => `h-8 rounded-full px-3 console-action transition ${on ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`;
  const field = "inset-field h-10 w-full rounded-md bg-bg px-3 text-sm";
  return (
    <form
      className="space-y-3 rounded-lg bg-surface-2 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        const err = await onSave(kind, title, t);
        setSaving(false);
        if (err) setError(err);
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">{existing ? "Edit countdown" : "New countdown"}</p>
        <IconButton label="Cancel" onClick={onCancel} className="h-8 w-8">
          <X size={15} />
        </IconButton>
      </div>
      <div className="inline-flex rounded-full bg-surface-3 p-0.5" role="group" aria-label="What it shows">
        {(
          [
            ["countdown", "Countdown"],
            ["clock", "Clock"],
          ] as const
        ).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={kind === v} onClick={() => setKind(v)} className={pill(kind === v)}>
            {label}
          </button>
        ))}
      </div>
      {kind === "countdown" && (
        <>
          <div className="inline-flex rounded-full bg-surface-3 p-0.5" role="group" aria-label="Counts down">
            <button type="button" aria-pressed={t.mode === "at"} onClick={() => setT({ ...t, mode: "at" })} className={pill(t.mode === "at")}>
              To a time
            </button>
            <button type="button" aria-pressed={t.mode === "in"} onClick={() => setT({ ...t, mode: "in" })} className={pill(t.mode === "in")}>
              For minutes
            </button>
          </div>
          {t.mode === "at" ? (
            <label className="block">
              <span className="console-label text-muted">Counts down to</span>
              <input type="time" required value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} className={`${field} mt-1`} />
            </label>
          ) : (
            <label className="block">
              <span className="console-label text-muted">Minutes, from when it goes on screen</span>
              <input type="number" min={1} max={600} required value={t.minutes} onChange={(e) => setT({ ...t, minutes: Number(e.target.value) })} className={`${field} mt-1`} />
            </label>
          )}
        </>
      )}
      <label className="block">
        <span className="console-label text-muted">Words above the numbers</span>
        <input value={t.message} onChange={(e) => setT({ ...t, message: e.target.value })} maxLength={120} placeholder={kind === "clock" ? "e.g. The time is" : "e.g. Service starts in"} className={`${field} mt-1`} />
      </label>
      {kind === "countdown" && (
        <label className="block">
          <span className="console-label text-muted">When it reaches zero</span>
          <input value={t.after} onChange={(e) => setT({ ...t, after: e.target.value })} maxLength={120} placeholder="e.g. Welcome!" className={`${field} mt-1`} />
        </label>
      )}
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Name (optional)" className={field} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={saving}>
          {saving ? null : <Plus size={13} />} {existing ? "Save" : "Add slide"}
        </Button>
      </div>
    </form>
  );
}

export function TextEditor({
  existing,
  onCancel,
  onSave,
}: {
  existing: SavedSlide | null;
  onCancel: () => void;
  onSave: (title: string, body: string, heading: boolean) => Promise<string | void>;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  // A new slide shows its title; an existing one keeps what it was saved with.
  const [heading, setHeading] = useState(existing ? !!existing.heading : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-2 rounded-lg bg-surface-2 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!body.trim()) return setError("Write the words for the slide.");
        setSaving(true);
        const err = await onSave(title, body, heading);
        setSaving(false);
        if (err) setError(err);
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">{existing ? "Edit text slide" : "New text slide"}</p>
        <IconButton label="Cancel" onClick={onCancel} className="h-8 w-8">
          <X size={15} />
        </IconButton>
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        placeholder="Name, e.g. Welcome"
        className="inset-field h-10 w-full rounded-md bg-bg px-3 text-sm"
      />
      <label className="flex items-center gap-2 px-0.5 text-sm">
        <input type="checkbox" checked={heading} disabled={!title.trim()} onChange={(e) => setHeading(e.target.checked)} className="h-4 w-4 accent-[var(--accent-fill)]" />
        <span className={title.trim() ? "" : "text-faint"}>Show the name on screen as a heading</span>
      </label>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        rows={5}
        autoFocus
        placeholder={"The words on screen, one line per line\ne.g. Welcome to church!\nService starts at 9am"}
        className="inset-field w-full resize-y rounded-md bg-bg px-3 py-2 text-sm"
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={saving}>
          {saving ? null : <Plus size={13} />} {existing ? "Save" : "Add slide"}
        </Button>
      </div>
    </form>
  );
}
