"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/**
 * Inside a Link: `pending` while the page it opens is loading, `children`
 * otherwise. A tap shows straight away that something is happening.
 */
export function LinkPending({ pending, children = null }: { pending: ReactNode; children?: ReactNode }) {
  const { pending: loading } = useLinkStatus();
  return <>{loading ? pending : children}</>;
}
