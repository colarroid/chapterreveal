import type { LucideIcon } from "lucide-react";

// The pieces every page of the platform shares.

/** A page's opening: a large two-tone headline and a line beneath it. */
export function PageHead({ title, then, lead, children }: { title: string; then: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header>
      <h1 className="portal-title">
        {title}
        <br />
        <span className="text-muted">{then}</span>
      </h1>
      {lead && <p className="portal-lead mt-4 max-w-[34rem]">{lead}</p>}
      {children}
    </header>
  );
}

/** The dark square at the start of a row. */
export function Tile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#2f2f2f] text-white">
      <Icon size={18} strokeWidth={1.75} />
    </span>
  );
}

/** Nothing here yet. */
export function Empty({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-surface px-6 py-14 text-center">
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full border border-line bg-bg text-ink">
        <Icon size={18} strokeWidth={1.75} />
      </span>
      <p className="mt-4 font-semibold tracking-[-0.02em]">{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-snug text-muted">{line}</p>
    </div>
  );
}
