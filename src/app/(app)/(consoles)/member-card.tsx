"use client";

import Link from "next/link";
import { createContext, use, type ReactNode } from "react";
import { QrCode } from "@/components/qr-code";

/** The church's sign-up link for members. */
export const MemberLink = createContext("");

// Each console's right-hand column: what it holds, and under it the church's
// QR code for its members to scan. Learn more opens in its own tab, because
// leaving the console would end a service that's running.
export function SideColumn({ children }: { children: ReactNode }) {
  const link = use(MemberLink);
  return (
    <div className="flex min-h-0 flex-col gap-4">
      {children}
      {link && (
        <section aria-label="For church members" className="flex shrink-0 items-center gap-3 card p-3">
          <QrCode value={link} label="QR code for church members to sign up" className="h-[84px] w-[84px] shrink-0 rounded-md ring-1 ring-line" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">For church members</p>
            <p className="mt-0.5 text-sm leading-snug font-bold">Scan to read this week&apos;s sermon</p>
            <Link href="/sermon-summaries" target="_blank" className="mt-2 inline-flex h-7 items-center rounded-md bg-surface-2 px-2.5 text-xs font-semibold transition-colors hover:bg-surface-3">
              Learn more
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
