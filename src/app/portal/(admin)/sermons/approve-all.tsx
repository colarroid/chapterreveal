"use client";

import { CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Button, Notice } from "@/components/ui";

// Every summary waiting for approval, approved with one press (api/sermons/approve-all).
// Drafts with no preacher take the name typed here once.
export function ApproveAll({ waiting, unnamed, preachers }: { waiting: number; unnamed: number; preachers: string[] }) {
  const router = useRouter();
  const [preacher, setPreacher] = useState(preachers[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const needsName = unnamed > 0 && !preacher.trim();
  const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n.toLocaleString()} ${many}`);

  async function approve() {
    const yes = await confirmDialog({
      title: `Approve ${plural(waiting, "sermon", "sermons")}?`,
      body: "Each summary was written by AI from the transcript. Approved, it goes to your members, who are emailed about the new ones.",
      confirmLabel: "Approve all",
    });
    if (!yes) return;
    setBusy(true);
    setNote(null);
    const res = await fetch("/api/sermons/approve-all", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preacher }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { approved?: number; skipped?: number; sent?: number; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !data) return setNote({ tone: "error", text: data?.error ?? "Couldn't approve them just now. Try again." });
    const parts = [`Approved ${plural(data.approved ?? 0, "sermon", "sermons")}.`];
    if (data.sent) parts.push(`We emailed ${plural(data.sent, "member", "members")}.`);
    if (data.skipped) parts.push(`${plural(data.skipped, "is", "are")} still waiting: open ${data.skipped === 1 ? "it" : "them"} to finish.`);
    setNote({ tone: "ok", text: parts.join(" ") });
    router.refresh();
  }

  if (!waiting) return note ? <div className="mt-6"><Notice tone={note.tone}>{note.text}</Notice></div> : null;
  return (
    <section aria-label="Waiting for approval" className="card mt-10 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <p className="font-semibold">{plural(waiting, "sermon is", "sermons are")} waiting for approval</p>
          <p className="mt-1 text-sm text-muted">Open one to check and edit it, or approve them all at once.</p>
        </div>
        {unnamed > 0 && (
          <label className="flex w-full min-w-0 flex-col gap-1 text-sm sm:w-56">
            <span className="text-muted">Preacher, for {unnamed === 1 ? "the one" : `the ${unnamed}`} without one</span>
            <input value={preacher} onChange={(e) => setPreacher(e.target.value)} list="approve-all-preachers" maxLength={120} placeholder="e.g. Pastor James" className="h-9 rounded-md bg-surface px-3 ring-1 ring-line focus:ring-accent focus:outline-none" />
            <datalist id="approve-all-preachers">
              {preachers.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
        )}
        <Button onClick={approve} disabled={busy || needsName}>
          <CheckCheck size={16} aria-hidden />
          {busy ? "Approving…" : `Approve all ${waiting.toLocaleString()}`}
        </Button>
      </div>
      {note && (
        <div className="mt-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}
    </section>
  );
}
