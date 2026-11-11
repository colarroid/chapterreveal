"use client";

import { Check, Copy, Download, Maximize, MonitorUp, MonitorX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { QrCode, qrPath } from "@/components/qr-code";
import { Button, Field, IconButton, Notice } from "@/components/ui";
import type { DisplayTheme } from "@/lib/display/theme";
import { ScreenSender } from "@/lib/live/screen";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PageHead } from "../ui";

// True whenever it's shown: a summary reaches members once the pastor approves it, often days after the service.
import { QR_CAPTION, QR_HEADING, qrTheme } from "@/lib/live/member-qr";

const MESSAGE = "Scan to read our sermons on your phone";

// The church's one sign-up link and its QR code: to view, copy, download, show
// full screen on this computer, or put on the projector and livestream screens.
export function MembersPanel({
  churchId,
  churchName,
  screenToken,
  theme,
  siteUrl,
  slug: initialSlug,
  count,
  isAdmin,
}: {
  churchId: string;
  churchName: string;
  screenToken: string;
  theme: DisplayTheme;
  siteUrl: string;
  slug: string;
  count: number;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [slug, setSlug] = useState(initialSlug);
  const [draft, setDraft] = useState(initialSlug);
  const [copied, setCopied] = useState(false);
  const [full, setFull] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const link = `${siteUrl.replace(/\/$/, "")}/c/${slug}`;

  const screen = useRef<ScreenSender | null>(null);
  useEffect(() => {
    if (!screenToken) return;
    const s = new ScreenSender(supabaseBrowser(), churchId, screenToken);
    s.theme = theme;
    screen.current = s;
    return () => s.close();
  }, [churchId, screenToken, theme]);

  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full]);

  async function copy() {
    await navigator.clipboard.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function download() {
    const { path, size } = qrPath(link);
    const scale = 20;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#000";
    ctx.fill(new Path2D(path));
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${slug}-qr-code.png`;
    a.click();
  }

  function project(on: boolean) {
    void screen.current?.show(on ? { kind: "qr", qr: link, label: "", lines: [], translation: "", heading: QR_HEADING, caption: QR_CAPTION, theme: qrTheme(theme) } : null);
    setOnScreen(on);
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const yes = await confirmDialog({
      title: "Change your church's link?",
      body: "The QR code changes with it, so any flyers or slides with the old one stop working.",
      confirmLabel: "Change it",
    });
    if (!yes) return;
    const { data, error } = await supabaseBrowser().rpc("set_member_slug", { p_slug: draft });
    if (error) return setNote({ tone: "error", text: error.message });
    setSlug(data as string);
    setDraft(data as string);
    setNote({ tone: "ok", text: "Link changed." });
    router.refresh();
  }

  return (
    <main className="portal-main">
      <PageHead
        title="QR code"
        then="for joining your church."
        lead={`${count === 1 ? "1 person has" : `${count} people have`} joined. Anyone who scans this code signs up and is connected to ${churchName}, and can read its approved sermons.`}
      />
      {note && (
        <div className="mt-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <section className="card mt-10 grid gap-6 p-5 sm:grid-cols-[220px_1fr] sm:p-6">
        <QrCode value={link} label={`QR code for ${churchName}`} className="mx-auto w-full max-w-[220px] rounded-md ring-1 ring-line sm:mx-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Your church&apos;s link</p>
          <p className="mt-1 text-[15px] break-all">{link}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void copy()}>
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy link"}
            </Button>
            <Button size="sm" variant="secondary" onClick={download}>
              <Download size={13} /> Download
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setFull(true)}>
              <Maximize size={13} /> Full screen
            </Button>
          </div>
          <div className="mt-5 border-t border-line pt-5">
            {onScreen ? (
              <Button size="sm" onClick={() => project(false)}>
                <MonitorX size={13} /> Take it off the screens
              </Button>
            ) : (
              <Button size="sm" disabled={!screenToken} onClick={() => project(true)}>
                <MonitorUp size={13} /> Put on the projector
              </Button>
            )}
            <p className="mt-2 text-xs text-muted">It replaces what&apos;s on your output screens. The next verse or slide from the console replaces it.</p>
          </div>
        </div>
      </section>

      {isAdmin && (
        <form className="card mt-6 p-5 sm:p-6" onSubmit={(e) => void rename(e)}>
          <Field label="Link name" hint="Letters, numbers and dashes. Changing it breaks any QR codes already printed." value={draft} onChange={(e) => setDraft(e.target.value.toLowerCase())} maxLength={60} />
          <Button size="sm" variant="secondary" type="submit" className="mt-3" disabled={draft === slug || draft.length < 3}>
            Save link name
          </Button>
        </form>
      )}

      {full && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-white p-6 text-black">
          <IconButton label="Close" className="absolute top-4 right-4" onClick={() => setFull(false)}>
            <X size={18} />
          </IconButton>
          <p className="text-center text-3xl font-bold">{MESSAGE}</p>
          <QrCode value={link} label={`QR code for ${churchName}`} className="w-[min(70vh,80vw)]" />
        </div>
      )}
    </main>
  );
}
