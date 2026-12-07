"use client";

import { ArrowUpRight, LoaderCircle, MonitorPlay } from "lucide-react";
import { useState } from "react";

/** Opens the console on the main site, signed in, with no second sign-in. */
export function LaunchConsole() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function launch() {
    setBusy(true);
    setProblem("");
    // Opened now, in the click: a browser blocks a tab opened after waiting on the network.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const res = await fetch("/api/portal/launch", { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    setBusy(false);
    if (data?.url) {
      // If the browser blocked the tab anyway, go there in this one.
      if (tab) tab.location.href = data.url;
      else window.location.assign(data.url);
      return;
    }
    tab?.close();
    setProblem(data?.error ?? "Couldn't open the console just now.");
  }

  return (
    <div>
      {problem && <p className="mb-2 px-2 text-xs text-negative-ink">{problem}</p>}
      <button
        type="button"
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => void launch()}
        className="flex h-10 w-full items-center gap-2.5 rounded-md bg-surface-2 px-3 text-sm font-semibold tracking-[-0.02em] transition-colors hover:bg-surface-3"
      >
        {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <MonitorPlay size={16} aria-hidden />}
        <span className="min-w-0 flex-1 truncate text-left">Launch console</span>
        <ArrowUpRight size={14} className="text-muted" aria-hidden />
      </button>
    </div>
  );
}
