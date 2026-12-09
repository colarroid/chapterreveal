"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { reportError } from "@/lib/ops/error-report";

// A page in the app broke while drawing: the error goes to the service check
// (lib/ops/error-report.ts) and the operator gets a way straight back. A
// reload comes back to where they were (the consoles keep their place).
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "render"), [error]);
  return (
    <div className="grid flex-1 place-items-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold">Something went wrong on this page</h1>
        <p className="mt-2 text-sm text-muted">We&apos;ve been told about it. Reload to carry on where you were; the projector keeps showing meanwhile.</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => location.reload()}>Reload</Button>
          <Button variant="outline" onClick={reset}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
