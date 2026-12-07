"use client";

import { Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Dropdown } from "@/components/dropdown";
import { Button, Chip, Field, IconButton, Notice } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PageHead } from "../ui";

type Audience = "all" | "male" | "female";

export interface SentMessage {
  id: string;
  audience: Audience;
  title: string;
  body: string;
  created_at: string;
}

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: "all", label: "All members" },
  { value: "male", label: "Male only" },
  { value: "female", label: "Female only" },
];
const nameOf = (a: Audience) => AUDIENCES.find((x) => x.value === a)!.label;
const people = (n: number) => (n === 1 ? "1 member" : `${n.toLocaleString()} members`);

// A message to the church's members, read in their app.
export function Messages({ churchId, userId, sent, counts }: { churchId: string; userId: string; sent: SentMessage[]; counts: Record<Audience, number> }) {
  const router = useRouter();
  const [audience, setAudience] = useState<Audience>("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const reach = counts[audience];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const yes = await confirmDialog({
      title: `Send to ${people(reach)}?`,
      body: `"${title.trim()}" goes to ${nameOf(audience).toLowerCase()} straight away.`,
      confirmLabel: "Send message",
    });
    if (!yes) return;
    setBusy(true);
    setNote(null);
    const { error } = await supabaseBrowser().from("church_messages").insert({ church_id: churchId, audience, title: title.trim(), body: body.trim(), sent_by: userId });
    setBusy(false);
    if (error) return setNote({ tone: "error", text: "Couldn't send that just now. Try again." });
    setTitle("");
    setBody("");
    setNote({ tone: "ok", text: `Sent to ${people(reach)}.` });
    router.refresh();
  }

  async function remove(m: SentMessage) {
    const yes = await confirmDialog({ title: "Delete this message?", body: "Your members won't see it any more.", confirmLabel: "Delete", danger: true });
    if (!yes) return;
    const { error } = await supabaseBrowser().from("church_messages").delete().eq("id", m.id);
    if (error) setNote({ tone: "error", text: "Couldn't delete that just now. Try again." });
    else router.refresh();
  }

  return (
    <main className="portal-main">
      <PageHead title="Messages" then="to your members." lead="Members read these in the Notifications tab of their app. No email is sent." />

      <form className="card mt-10 space-y-5 p-5 sm:p-6" onSubmit={(e) => void send(e)}>
        {note && <Notice tone={note.tone}>{note.text}</Notice>}
        <div className="space-y-1.5">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
            <Field label="Title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            <div>
              <span className="text-sm font-bold">Send to</span>
              <Dropdown
                ariaLabel="Send to"
                value={audience}
                onChange={(v) => setAudience(v as Audience)}
                options={AUDIENCES.map((a) => ({ value: a.value, label: `${a.label} (${counts[a.value].toLocaleString()})` }))}
                className="portal-select mt-1.5 h-[47px] w-full text-[15px]"
              />
            </div>
          </div>
          {audience !== "all" && counts.all > counts.male + counts.female && (
            <p className="text-xs text-muted">{people(counts.all - counts.male - counts.female)} haven&apos;t shared their gender, so they only get messages to all members.</p>
          )}
        </div>
        <label className="block">
          <span className="text-sm font-bold">Message</span>
          <textarea required rows={5} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} className="inset-field mt-1.5 block w-full rounded-md bg-bg px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
        </label>
        <Button type="submit" loading={busy} disabled={busy || !reach || !title.trim() || !body.trim()}>
          <Send size={14} /> Send message
        </Button>
      </form>

      <h2 className="mt-12 text-base leading-6 font-semibold tracking-[-0.02em]">Sent</h2>
      {!sent.length ? (
        <p className="mt-1 text-sm text-muted">Messages you send appear here.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {sent.map((m) => (
            <li key={m.id} className="card flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{m.title}</p>
                  <Chip>{nameOf(m.audience)}</Chip>
                </div>
                <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-muted">{m.body}</p>
                <p className="mt-1.5 text-xs text-faint">{new Date(m.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              <IconButton label={`Delete ${m.title}`} className="hover:text-negative-ink" onClick={() => void remove(m)}>
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
