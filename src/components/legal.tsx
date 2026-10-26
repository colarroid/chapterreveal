import type { ReactNode } from "react";
import { LEGAL } from "@/lib/brand";

// Building blocks for the Terms of Use and Privacy Policy pages, in the
// site's type: the date as a small mono label over a serif headline, serif
// section headings, and Geist at 300 for reading.

export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article>
      <p className="type-eyebrow pb-6 text-muted">Last updated {LEGAL.updated}</p>
      <h1 className="type-display">{title}</h1>
      <div className="mt-10 text-lg leading-relaxed font-light">{intro}</div>
      <div className="mt-16 space-y-14">{children}</div>
    </article>
  );
}

export function Clause({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section id={title.toLowerCase().replace(/[^a-z]+/g, "-")} className="scroll-mt-6">
      <h2 className="font-serif text-[1.75rem] leading-[1.15] font-[440] tracking-[-0.01em]">
        <span className="mr-2 text-muted tabular-nums">{n}.</span>
        {title}
      </h2>
      <div className="mt-5 space-y-4 text-base leading-relaxed font-light text-ink/90 [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_b]:font-medium [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2">
        {children}
      </div>
    </section>
  );
}

/** A setting from LEGAL, or a visible placeholder until it's filled in. */
export function Fill({ value }: { value: string }) {
  return value ? <>{value}</> : <span className="rounded bg-warning/15 px-1 text-warning">[to be confirmed]</span>;
}

export function ContactEmail() {
  return LEGAL.contactEmail ? <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a> : <Fill value="" />;
}
