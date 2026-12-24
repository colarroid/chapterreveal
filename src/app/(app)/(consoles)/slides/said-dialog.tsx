"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CanvasView } from "@/components/canvas-view";
import { Button, IconButton } from "@/components/ui";
import type { CanvasDoc, LookKey, MadeKind } from "@/lib/slides/canvas";
import { buildSlide, MAX_ACCOUNTS, MAX_NAMES, redraw, saysSomething, type Said } from "@/lib/slides/looks";

// Changing what a slide made from words says (lib/slides/looks.ts): its
// title, day and time, names or accounts, with the slide beside them as it
// will look. The rest (moving things, pictures) is the editor's.

const FIELD = "inset-field w-full rounded-lg bg-bg px-3 text-sm";
const KINDS: [MadeKind, string][] = [
  ["say", "Words"],
  ["event", "Event"],
  ["names", "Names"],
  ["give", "Accounts"],
];

/** The same words, laid out another way. */
function as(kind: MadeKind, s: Said): Said {
  const line = "line" in s ? s.line : "";
  if (kind === "event") return { kind, title: s.title, line, day: "", time: "" };
  if (kind === "say") return { kind, title: s.title, line };
  if (kind === "names") return { kind, title: s.title, names: [] };
  return { kind, title: s.title, line, accounts: [{ label: "", number: "" }] };
}

function Text({ label, value, onChange, placeholder, max = 120, autoFocus }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number; autoFocus?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="text-[13px] font-semibold">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} autoFocus={autoFocus} className={`${FIELD} mt-1.5 h-10`} />
    </label>
  );
}

export function SaidDialog({
  heading,
  initial,
  look,
  doc,
  kinds = false,
  saveLabel = "Save",
  onSave,
  onClose,
  onEditor,
  onRemove,
}: {
  heading: string;
  initial: Said;
  look: LookKey;
  /** The slide as it is, when it's already made: what was added to it by hand stays. */
  doc?: CanvasDoc;
  /** Lets it be laid out another way (a slide of the church's own). */
  kinds?: boolean;
  saveLabel?: string;
  onSave: (said: Said) => Promise<string | void> | string | void;
  onClose: () => void;
  /** Opens it in the editor instead. */
  onEditor?: () => void;
  /** Leaves this one out. */
  onRemove?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const [said, setSaid] = useState<Said>(() => (initial.kind === "give" && !initial.accounts.length ? { ...initial, accounts: [{ label: "", number: "" }] } : initial));
  const [names, setNames] = useState(initial.kind === "names" ? initial.names.join("\n") : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now: Said = said.kind === "names" ? { ...said, names: names.split("\n").map((n) => n.trim()).filter(Boolean) } : said;
  const shown = doc?.made?.kind === now.kind ? redraw(doc, { said: now, look }) : buildSlide(now, look);
  const save = async () => {
    if (!saysSomething(now)) return setError(!now.title.trim() ? "Give it a title." : now.kind === "give" ? "Add an account number." : "Add a name.");
    setBusy(true);
    const problem = await onSave(now);
    setBusy(false);
    if (problem) setError(problem);
  };
  return (
    <dialog
      ref={dialog}
      aria-label={heading}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      className="dialog-in modal-surface m-auto max-h-[calc(100dvh-32px)] w-[min(860px,calc(100vw-32px))] overflow-y-auto p-0"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="p-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="min-w-0 flex-1 text-base font-bold">{heading}</h2>
          {kinds && (
            <div role="radiogroup" aria-label="Laid out as" className="flex flex-wrap gap-1">
              {KINDS.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={said.kind === k} onClick={() => setSaid(as(k, said))} className={`h-8 rounded-lg px-3 text-[13px] font-semibold transition ${said.kind === k ? "bg-ink text-bg" : "text-muted hover:bg-surface-2 hover:text-ink"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="space-y-3.5">
            <Text label="Title" value={said.title} onChange={(title) => setSaid({ ...said, title })} max={90} autoFocus={said.kind !== "give"} />
            {said.kind === "event" && (
              <div className="grid grid-cols-2 gap-3">
                <Text label="Day" value={said.day} onChange={(day) => setSaid({ ...said, day })} placeholder="Sunday 10 January" max={48} />
                <Text label="Time" value={said.time} onChange={(time) => setSaid({ ...said, time })} placeholder="9:00 am" max={32} />
              </div>
            )}
            {said.kind === "names" ? (
              <label className="block">
                <span className="text-[13px] font-semibold">Names, one on each line</span>
                <textarea value={names} onChange={(e) => setNames(e.target.value)} rows={6} maxLength={800} className={`${FIELD} mt-1.5 resize-none py-2.5 leading-relaxed`} />
                {now.kind === "names" && now.names.length > MAX_NAMES && <span className="mt-1 block text-xs text-warning">The first {MAX_NAMES} show. Put the rest on another slide.</span>}
              </label>
            ) : (
              <Text label={said.kind === "give" ? "Account name" : "A line under it"} value={said.line} onChange={(line) => setSaid({ ...said, line })} max={180} />
            )}
            {said.kind === "give" && (
              <div>
                <span className="text-[13px] font-semibold">Accounts</span>
                <ul className="mt-1.5 space-y-2">
                  {said.accounts.map((a, i) => {
                    const change = (patch: Partial<typeof a>) => setSaid({ ...said, accounts: said.accounts.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <li key={i} className="flex items-center gap-2">
                        <input value={a.label} onChange={(e) => change({ label: e.target.value })} maxLength={48} placeholder="Bank, or what it's for" aria-label={`Account ${i + 1}: bank or what it's for`} className={`${FIELD} h-10 min-w-0 flex-1`} />
                        <input value={a.number} onChange={(e) => change({ number: e.target.value })} maxLength={34} placeholder="Number" aria-label={`Account ${i + 1}: number`} className={`${FIELD} h-10 min-w-0 flex-1 tabular-nums`} />
                        {said.accounts.length > 1 && (
                          <IconButton label="Take it off" onClick={() => setSaid({ ...said, accounts: said.accounts.filter((_, j) => j !== i) })} className="h-9 w-9 shrink-0">
                            <Trash2 size={15} />
                          </IconButton>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {said.accounts.length < MAX_ACCOUNTS && (
                  <button type="button" onClick={() => setSaid({ ...said, accounts: [...said.accounts, { label: "", number: "" }] })} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-accent transition hover:bg-accent-fill/10">
                    <Plus size={14} /> Another account
                  </button>
                )}
              </div>
            )}
          </div>
          <div>
            <div className="corners-plain relative aspect-video overflow-hidden rounded-lg ring-1 ring-line">
              <CanvasView doc={shown} still />
            </div>
            {said.kind === "give" && <p className="mt-2 text-xs text-muted">Check each number against your bank&rsquo;s own record before a service.</p>}
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-[13px] font-semibold text-negative-ink">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {onEditor && (
            <Button type="button" size="sm" variant="secondary" onClick={onEditor}>
              Open in the editor
            </Button>
          )}
          {onRemove && (
            <Button type="button" size="sm" variant="secondary" onClick={onRemove}>
              Leave it out
            </Button>
          )}
          <span className="flex-1" />
          <Button type="button" size="sm" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={busy}>
            {saveLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
