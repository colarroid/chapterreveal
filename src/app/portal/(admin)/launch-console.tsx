"use client";

import { MonitorPlay } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";

/** Opens the console on the main site, signed in, with no second sign-in. */
export function LaunchConsole() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function launch() {
    setBusy(true);
    setProblem("");
    const res = await fetch("/api/portal/launch", { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (data?.url) {
      window.location.assign(data.url);
      return;
    }
    setBusy(false);
    setProblem(data?.error ?? "Couldn't open the console just now.");
  }

  return (
    <div className="flex items-center gap-2">
      {problem && <span className="hidden text-xs text-negative sm:inline">{problem}</span>}
      <Button size="sm" loading={busy} disabled={busy} onClick={() => void launch()}>
        <MonitorPlay size={13} /> Launch console
      </Button>
    </div>
  );
}
