import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { breadcrumbs, faqPage, JsonLd } from "@/lib/seo";
import { SOLUTION_PAGES } from "@/lib/solution-pages";

// The pages written for what churches search for ("church presentation software", "EasyWorship
// alternative"…): a heading and a plain answer first, then sections, questions with their
// FAQPage data, and links to the other such pages. Each page is its own words; this is the frame.

export interface SolutionSection {
  heading: string;
  body: ReactNode;
}

export interface SolutionFaq {
  question: string;
  /** Plain text: it goes into the FAQPage data too. */
  answer: string;
}


export const SOLUTION_LINK = "underline decoration-line underline-offset-4 transition-colors hover:decoration-ink";

export function SolutionPage({
  path,
  crumb,
  heading,
  intro,
  sections,
  faqs,
}: {
  path: string;
  /** The page's short name, for the breadcrumb. */
  crumb: string;
  heading: string;
  /** The answer, in a sentence or two, under the heading. */
  intro: ReactNode;
  sections: SolutionSection[];
  faqs: SolutionFaq[];
}) {
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: crumb, path })} />
      {faqs.length > 0 && <JsonLd data={faqPage(faqs)} />}
      <SiteHeader light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[220px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <h1 className="type-hero">
            <Words text={heading} />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px]" style={{ "--delay": "0.6s" } as CSSProperties}>
          <div className="type-body space-y-4">{intro}</div>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Link href="/signup" className={`${button} bg-ink text-bg hover:opacity-90`}>
              Set up your church free
            </Link>
            <Link href="/videos" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
              Watch it in a service
            </Link>
          </div>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-24 px-5 pt-12 pb-28 sm:px-12 sm:space-y-28 sm:pt-16">
        {sections.map((s) => (
          <Reveal key={s.heading} as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
            <h2 className="type-display-sm lg:col-span-5">
              <Words text={s.heading} />
            </h2>
            <div className="reveal-fade space-y-5 type-body text-muted lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
              {s.body}
            </div>
          </Reveal>
        ))}

        {faqs.length > 0 && (
          <Reveal as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
            <h2 className="type-display-sm lg:col-span-5">
              <Words text="Questions churches ask." />
            </h2>
            <dl className="reveal-fade space-y-8 lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
              {faqs.map((f) => (
                <div key={f.question}>
                  <dt className="type-body font-semibold text-ink">{f.question}</dt>
                  <dd className="mt-2 type-body text-muted">{f.answer}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        )}

        <Reveal as="section" className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display-sm lg:col-span-5">
            <Words text="See also." />
          </h2>
          <ul className="reveal-fade space-y-3 type-body lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
            {[...SOLUTION_PAGES.filter((p) => p.href !== path), { href: "/features", label: "Every feature" }, { href: "/pricing", label: "Pricing" }, { href: "/faq", label: "FAQ" }].map((p) => (
              <li key={p.href}>
                <Link href={p.href} className={SOLUTION_LINK}>
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
      </main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
