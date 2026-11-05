"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";

/** Asks the AI for a draft of a service that has none, and waits for it. */
export function WriteSummary({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function write() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/sermons/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_id: serviceId, wait: true }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setError(((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't reach ReedArk just now.");
  }

  return (
    <>
      {error && <span className="min-w-0 text-xs text-negative">{error}</span>}
      <Button size="sm" variant="secondary" loading={busy} className="shrink-0" onClick={() => void write()}>
        Write summary
      </Button>
    </>
  );
}
