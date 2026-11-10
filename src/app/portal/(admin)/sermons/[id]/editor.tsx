"use client";

import { ArrowLeft, ChevronDown, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  service_name: string;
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
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const stretch = (s: ServicePart) => `${clock(s.started_at)}${s.ended_at ? ` to ${clock(s.ended_at)}` : ""}`;

/** Offered as they type; anything else is fine, like a conference's name. */
const SERVICE_NAMES = ["Sunday Service", "First Service", "Second Service", "Midweek Service", "Bible Study", "Prayer Meeting", "Conference", "Special Service"];

const AREA = "inset-field mt-1.5 block w-full rounded-md bg-bg px-3.5 py-3 text-[15px] leading-relaxed text-ink placeholder:text-faint";

/** A list of short texts, one box each. */
function Lines({ label, items, onChange, disabled, add }: { label: string; items: string[]; onChange: (v: string[]) => void; disabled: boolean; add: string }) {
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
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

// One service: its summary to correct and approve, with what was said kept
// behind a button. Summaries are written by themselves after a service; one
// opened without any is written then (its console closed before it could
// ask). The pastor, or an admin they chose, names who preached (the AI never
// guesses) and approves it. Everyone else on the media team can read it.
export function SermonView({
  sermon,
  parts,
  nearby,
  cantGenerate,
  canApprove,
  preachers,
  userId,
}: {
  sermon: Sermon | null;
  /** The services this is from, in order, with what was said in each. */
  parts: (ServicePart & { transcript: string })[];
  /** Other services around the same time, which could be joined to it. */
  nearby: ServicePart[];
  /** Why there's nothing to summarise, when there isn't. */
  cantGenerate: string | null;
  canApprove: boolean;
  preachers: string[];
  userId: string;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(!sermon && !cantGenerate);
  const [showTranscript, setShowTranscript] = useState(false);
  // Parts are worked out by themselves, so this is only for correcting them.
  const [showJoin, setShowJoin] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const published = sermon?.status === "published";
  const partIds = parts.map((p) => p.id);
  const firstId = parts[0].id;
  const asked = useRef(false);
  useEffect(() => {
    if (sermon || cantGenerate || asked.current) return;
    asked.current = true;
    void (async () => {
      const res = await fetch("/api/sermons/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service_id: firstId, wait: true }),
      }).catch(() => null);
      const data = (await res?.json().catch(() => null)) as { error?: string } | null;
      setGenerating(false);
      if (res?.ok) router.refresh();
      else setNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
    })();
  }, [sermon, cantGenerate, firstId, router]);

  // Only an approver can write over a summary that exists.
  const mayRewrite = !sermon || (canApprove && !published);

  async function generate(serviceIds: string[]) {
    setGenerating(true);
    setNote(null);
    const res = await fetch("/api/sermons/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_ids: serviceIds }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setGenerating(false);
    if (res?.ok) router.refresh();
    else setNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
  }

  async function rewrite(serviceIds: string[], question: string) {
    if (sermon) {
      const yes = await confirmDialog({
        title: question,
        body: sermon.edited_at ? "The AI writes this summary again, so your changes to it are replaced." : "The AI writes this summary again. It can take a minute or two.",
        confirmLabel: "Write it again",
      });
      if (!yes) return;
    }
    await generate(serviceIds);
  }

  return (
    <main className="portal-main">
      <Link href="/sermons" className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Sermons
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="portal-title">{day(parts[0].started_at)}</h1>
          <p className="portal-lead mt-3">{parts.map(stretch).join(" and ")}</p>
        </div>
      </div>
      {!sermon && cantGenerate && <p className="mt-2 text-sm text-muted">There&apos;s no summary for this service. {cantGenerate}</p>}
      {generating && <p className="mt-2 text-sm text-muted">Writing the summary. This can take a minute or two.</p>}
      {note && (
        <div className="mt-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <div className="mt-10 space-y-6">
        {sermon && (
          <SummaryEditor
            key={sermon.id}
            sermon={sermon}
            canApprove={canApprove}
            preachers={preachers}
            userId={userId}
          />
        )}

        {((canApprove && !published && parts.length > 1) || (mayRewrite && nearby.length > 0)) && (
          <section aria-label="Parts of this sermon" className="card p-5 sm:p-6">
            {canApprove && !published && parts.length > 1 && (
              <>
                <h2 className="font-semibold">This sermon is in {parts.length} parts</h2>
                <ul className="mt-2 space-y-1">
                  {parts.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate text-muted">{stretch(p)}</span>
                      <Button size="sm" variant="ghost" disabled={generating} onClick={() => void rewrite(partIds.filter((id) => id !== p.id), "Take this part out?")}>
                        Take out
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {mayRewrite && nearby.length > 0 && (
              <div className={parts.length > 1 ? "mt-5" : ""}>
                <button type="button" aria-expanded={showJoin} onClick={() => setShowJoin((v) => !v)} className="-my-2 py-2 text-sm font-semibold underline underline-offset-4 hover:text-accent">
                  Is part of this sermon missing?
                </button>
              {showJoin && (
              <>
              <p className="mt-1 text-xs text-muted">ReedArk joins the parts of a sermon by itself. If it missed one, join it below to make one summary from both.</p>
              <ul className="mt-2 space-y-1">
                {nearby.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 text-sm">
                    <span className="min-w-0 flex-1 truncate text-muted">
                      {new Date(s.started_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, {stretch(s)}
                    </span>
                    <Button size="sm" variant="secondary" disabled={generating} onClick={() => void rewrite([...partIds, s.id], "Join this part to the sermon?")}>
                      Join
                    </Button>
                  </li>
                ))}
              </ul>
              </>
              )}
              </div>
            )}
          </section>
        )}

        <section aria-label="Original transcript">
          <Button variant="secondary" size="sm" aria-expanded={showTranscript} onClick={() => setShowTranscript((v) => !v)}>
            <ChevronDown size={13} className={`transition-transform ${showTranscript ? "rotate-180" : ""}`} /> {showTranscript ? "Hide original transcript" : "Show original transcript"}
          </Button>
          {showTranscript && (
            <div className="card mt-3 p-5 sm:p-6">
              {parts.map((p) => (
                <div key={p.id} className="mt-4 first:mt-0">
                  {parts.length > 1 && <p className="mb-2 text-sm font-semibold">{stretch(p)}</p>}
                  {p.transcript ? <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink">{p.transcript}</p> : <p className="text-sm text-muted">Nothing was heard.</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function SummaryEditor({
  sermon,
  canApprove,
  preachers,
  userId,
}: {
  sermon: Sermon;
  canApprove: boolean;
  preachers: string[];
  userId: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(sermon.title);
  const [serviceName, setServiceName] = useState(sermon.service_name);
  const [preacher, setPreacher] = useState(sermon.preacher ?? "");
  const [overview, setOverview] = useState(sermon.overview);
  const [points, setPoints] = useState(sermon.key_points);
  const [questions, setQuestions] = useState(sermon.reflection_questions);
  const [scriptures, setScriptures] = useState(sermon.scriptures);
  const [busy, setBusy] = useState<"save" | "publish" | "unpublish" | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const published = sermon.status === "published";
  const readOnly = !canApprove;
  const named = preacher.trim().length > 0;
  const complete = named && title.trim().length > 0 && serviceName.trim().length > 0 && overview.trim().length > 0;

  async function update(fields: Record<string, unknown>, which: NonNullable<typeof busy>, done: string) {
    setBusy(which);
    setNote(null);
    const now = new Date().toISOString();
    const { error } = await supabaseBrowser()
      .from("sermon_summaries")
      .update({
        title: title.trim(),
        // Never empty in the database, even on a draft saved with the box cleared.
        service_name: serviceName.trim() || "Sunday Service",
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
    return !error;
  }

  async function publish() {
    const done = await update({ status: "published", published_at: new Date().toISOString(), published_by: userId }, "publish", "Approved and published.");
    if (!done) return;
    // Members hear about it once. If this doesn't get through, the daily job sends it.
    const res = await fetch("/api/sermons/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sermon.id }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { sent?: number; held?: boolean } | null;
    if (data?.sent) setNote({ tone: "ok", text: `Approved and published. We emailed ${data.sent === 1 ? "1 member" : `${data.sent.toLocaleString()} members`}.` });
    // One email a day: members were emailed about another sermon today already.
    else if (data?.held) setNote({ tone: "ok", text: "Approved and published. Members were emailed today already, so they'll get this one in tomorrow morning's email." });
  }

  async function unpublish() {
    const yes = await confirmDialog({ title: "Unpublish this sermon?", body: "It goes back to waiting for approval, and nobody else can see it.", confirmLabel: "Unpublish", danger: true });
    if (yes) await update({ status: "draft", published_at: null, published_by: null }, "unpublish", "Unpublished.");
  }

  return (
    <section aria-label="Summary" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 flex-1 font-semibold">Summary</h2>
        {published ? <Chip tone="ok">Approved</Chip> : <Chip tone="warn">Waiting for approval</Chip>}
      </div>

      {!published && (
        <div className="mt-4">
          <Notice>
            {canApprove
              ? "Written by AI from the transcript, so it may have mistakes. Check it says what was preached, and that nothing personal is in it (names, prayer requests, testimonies)."
              : "Written by AI and waiting for a church admin to approve it."}
          </Notice>
        </div>
      )}
      {note && (
        <div className="mt-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <div className="mt-6 space-y-6">
        <Field label="Title" value={title} disabled={readOnly} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <Field
          label="Service name"
          hint={readOnly ? undefined : "Members see this with the sermon. Change it for a First or Second Service, a weekday service, or a special event or conference."}
          value={serviceName}
          disabled={readOnly}
          list="sermon-service-names"
          onChange={(e) => setServiceName(e.target.value)}
          maxLength={80}
        />
        <datalist id="sermon-service-names">
          {SERVICE_NAMES.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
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
          <span className="text-sm font-semibold">Overview</span>
          <textarea rows={5} value={overview} disabled={readOnly} onChange={(e) => setOverview(e.target.value)} className={AREA} />
        </label>
        <Lines label="Key point" items={points} onChange={setPoints} disabled={readOnly} add="Add a point" />
        <div>
          <p className="text-sm font-semibold">Scriptures</p>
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
    </section>
  );
}
