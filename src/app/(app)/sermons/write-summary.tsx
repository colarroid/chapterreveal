"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";

/** Asks the AI for a draft of one service, or of several as one sermon, and waits for it. */
export function WriteSummary({ serviceIds, label = "Write summary" }: { serviceIds: string[]; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function write() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/sermons/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_ids: serviceIds }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { id?: string; error?: string } | null;
    setBusy(false);
    if (res?.ok && data?.id) router.push(`/sermons/${data.id}`);
    else setError(data?.error ?? "Couldn't reach ReedArk just now.");
  }

  return (
    <>
      {error && <span className="min-w-0 text-xs text-negative">{error}</span>}
      <Button size="sm" variant="secondary" loading={busy} className="shrink-0" onClick={() => void write()}>
        {label}
      </Button>
    </>
  );
}
