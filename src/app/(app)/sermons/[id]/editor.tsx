"use client";

import { ArrowLeft, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Button, Chip, Field, IconButton, Notice } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

export interface Sermon {
  id: string;
  service_id: string;
  part_ids: string[];
  edited_at: string | null;
  status: "draft" | "published";
  title: string;
  preacher: string | null;
  overview: string;
  key_points: string[];
  reflection_questions: string[];
  scriptures: { label: string; translation: string; text?: string | null; credit?: string | null }[];
}

export interface ServicePart {
  id: string;
  started_at: string;
  ended_at: string | null;
}

const clock = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const stretch = (s: ServicePart) => `${new Date(s.started_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${clock(s.started_at)}${s.ended_at ? ` to ${clock(s.ended_at)}` : ""}`;

const AREA = "inset-field mt-1.5 block w-full rounded-md bg-bg px-3.5 py-3 text-[15px] leading-relaxed text-ink placeholder:text-faint";

/** A list of short texts, one box each. */
function Lines({ label, items, onChange, disabled, add }: { label: string; items: string[]; onChange: (v: string[]) => void; disabled: boolean; add: string }) {
  return (
    <div>
      <p className="text-sm font-bold">{label}</p>
      <ul className="mt-1.5 space-y-2">
        {items.map((text, i) => (
          <li key={i} className="flex items-start gap-2">
            <textarea
              aria-label={`${label} ${i + 1}`}
              rows={2}
              value={text}
              disabled={disabled}
              onChange={(e) => onChange(items.map((t, n) => (n === i ? e.target.value : t)))}
              className={`${AREA} mt-0`}
            />
            {!disabled && (
              <IconButton label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(items.filter((_, n) => n !== i))}>
                <X size={16} />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {!disabled && (
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => onChange([...items, ""])}>
          <Plus size={13} /> {add}
        </Button>
      )}
    </div>
  );
}

// The review screen: the pastor, or an admin they chose, corrects the AI's
// draft, names who preached (the AI never guesses) and approves it. Everyone
// else on the media team can read it.
export function SermonEditor({
  sermon,
  serviceAt,
  parts,
  nearby,
  canApprove,
  preachers,
  userId,
}: {
  sermon: Sermon;
  serviceAt: string | null;
  /** The services this sermon is from, in order. */
  parts: ServicePart[];
  /** Other services around the same time, which could be joined to it. */
  nearby: ServicePart[];
  canApprove: boolean;
  preachers: string[];
  userId: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(sermon.title);
  const [preacher, setPreacher] = useState(sermon.preacher ?? "");
  const [overview, setOverview] = useState(sermon.overview);
  const [points, setPoints] = useState(sermon.key_points);
  const [questions, setQuestions] = useState(sermon.reflection_questions);
  const [scriptures, setScriptures] = useState(sermon.scriptures);
  const [busy, setBusy] = useState<"save" | "publish" | "unpublish" | "parts" | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const published = sermon.status === "published";
  const readOnly = !canApprove;
  const named = preacher.trim().length > 0;
  const complete = named && title.trim().length > 0 && overview.trim().length > 0;

  async function update(fields: Record<string, unknown>, which: NonNullable<typeof busy>, done: string) {
    setBusy(which);
    setNote(null);
    const now = new Date().toISOString();
    const { error } = await supabaseBrowser()
      .from("sermon_summaries")
      .update({
        title: title.trim(),
        preacher: preacher.trim() || null,
        overview: overview.trim(),
        key_points: points.map((p) => p.trim()).filter(Boolean),
        reflection_questions: questions.map((q) => q.trim()).filter(Boolean),
        scriptures,
        edited_at: now,
        updated_at: now,
        ...fields,
      })
      .eq("id", sermon.id);
    setBusy(null);
    setNote(error ? { tone: "error", text: error.message } : { tone: "ok", text: done });
    if (!error) router.refresh();
  }

  const publish = () => update({ status: "published", published_at: new Date().toISOString(), published_by: userId }, "publish", "Approved and published.");

  // Joined or separated: the AI writes it again from the services chosen.
  async function rewrite(serviceIds: string[], question: string) {
    const edited = !!sermon.edited_at;
    const yes = await confirmDialog({
      title: question,
      body: edited ? "The AI writes this summary again from the chosen services, so your changes to it are replaced." : "The AI writes this summary again from the chosen services. It can take a minute or two.",
      confirmLabel: "Write it again",
    });
    if (!yes) return;
    setBusy("parts");
    setNote(null);
    const res = await fetch("/api/sermons/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_ids: serviceIds }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { id?: string; error?: string } | null;
    setBusy(null);
    if (res?.ok && data?.id) router.replace(`/sermons/${data.id}`);
    else setNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
  }

  async function unpublish() {
    const yes = await confirmDialog({ title: "Unpublish this sermon?", body: "It goes back to waiting for approval, and nobody else can see it.", confirmLabel: "Unpublish", danger: true });
    if (yes) await update({ status: "draft", published_at: null, published_by: null }, "unpublish", "Unpublished.");
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/sermons" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Sermons
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-2xl font-bold">{published ? "Approved sermon" : "Check this summary"}</h1>
        {published ? <Chip tone="ok">Approved</Chip> : <Chip tone="warn">Waiting for approval</Chip>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {serviceAt && new Date(serviceAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      </p>

      {!published && (
        <div className="mt-5">
          <Notice>
            {canApprove
              ? "Written by AI from the live transcript, so it may have mistakes. Check that it says what was preached, and that nothing personal is in it (names, prayer requests, testimonies)."
              : "Written by AI and waiting for your pastor or a church admin to approve it. You can read it here."}
          </Notice>
        </div>
      )}
      {note && (
        <div className="mt-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <div className="mt-6 space-y-6">
        <div>
          <p className="text-sm font-bold">{parts.length > 1 ? "Written from these parts" : "Written from this service"}</p>
          <ul className="mt-1.5 space-y-1">
            {parts.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-md bg-surface-2 px-3.5 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{stretch(s)}</span>
                <Link href={`/history/${s.id}`} className="shrink-0 text-muted underline underline-offset-4">
                  Transcript
                </Link>
                {canApprove && !published && parts.length > 1 && (
                  <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void rewrite(parts.filter((p) => p.id !== s.id).map((p) => p.id), "Take this part out?")}>
                    Take out
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {canApprove && !published && nearby.length > 0 && (
            <>
              <p className="mt-3 text-xs text-muted">Stopped and started again? Join the other part so the summary covers the whole sermon.</p>
              <ul className="mt-1.5 space-y-1">
                {nearby.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-md px-3.5 py-1 text-sm">
                    <span className="min-w-0 flex-1 truncate text-muted">{stretch(s)}</span>
                    <Button size="sm" variant="secondary" disabled={busy !== null} loading={busy === "parts"} onClick={() => void rewrite([...parts.map((p) => p.id), s.id], "Join this part to the sermon?")}>
                      Join
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <Field label="Title" value={title} disabled={readOnly} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <Field
          label="Preacher"
          hint={readOnly ? undefined : "Required before approving. The AI never guesses who preached."}
          value={preacher}
          disabled={readOnly}
          list="sermon-preachers"
          onChange={(e) => setPreacher(e.target.value)}
          maxLength={120}
        />
        <datalist id="sermon-preachers">
          {preachers.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <label className="block">
          <span className="text-sm font-bold">Overview</span>
          <textarea rows={5} value={overview} disabled={readOnly} onChange={(e) => setOverview(e.target.value)} className={AREA} />
        </label>
        <Lines label="Key point" items={points} onChange={setPoints} disabled={readOnly} add="Add a point" />
        <div>
          <p className="text-sm font-bold">Scriptures</p>
          {scriptures.length ? (
            <ul className="mt-1.5 space-y-2">
              {scriptures.map((s) => (
                <li key={s.label} className="flex items-start gap-2 rounded-md bg-surface-2 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {s.label} <span className="font-normal text-muted uppercase">{s.translation}</span>
                    </p>
                    {s.text && <p className="mt-1 font-serif text-[15px] leading-relaxed">{s.text}</p>}
                    {s.credit && <p className="mt-1 text-xs text-faint">{s.credit}</p>}
                  </div>
                  {!readOnly && (
                    <IconButton label={`Remove ${s.label}`} onClick={() => setScriptures(scriptures.filter((v) => v.label !== s.label))}>
                      <X size={15} />
                    </IconButton>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-muted">No verses were shown in this service.</p>
          )}
        </div>
        <Lines label="Question for the week" items={questions} onChange={setQuestions} disabled={readOnly} add="Add a question" />
      </div>

      {canApprove && (
        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-6">
          {published ? (
            <>
              <Button loading={busy === "save"} disabled={busy !== null || !complete} onClick={() => void update({}, "save", "Saved.")}>
                Save changes
              </Button>
              <Button variant="ghost" loading={busy === "unpublish"} disabled={busy !== null} onClick={() => void unpublish()}>
                Unpublish
              </Button>
            </>
          ) : (
            <>
              <Button loading={busy === "publish"} disabled={busy !== null || !complete} onClick={() => void publish()}>
                Approve and publish
              </Button>
              <Button variant="secondary" loading={busy === "save"} disabled={busy !== null} onClick={() => void update({}, "save", "Saved.")}>
                Save draft
              </Button>
            </>
          )}
          {!named && <span className="text-sm text-muted">Add who preached to approve this.</span>}
        </div>
      )}
    </main>
  );
}
