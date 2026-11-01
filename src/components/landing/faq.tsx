"use client";

import { useId, useState, type ReactNode } from "react";

// Questions and answers after gettakecontrol.app's FAQ: a dark band, the
// heading on the left (a small grey tag over a large two-line title), the
// questions on the right with hairlines between them. One open at a time; the
// first starts open. A minus/plus swaps with a quick fade and scale, closed
// questions are grey, and the answer slides open (grid rows 0fr to 1fr),
// indented to line up with the question.
//
// `light`: the same on the page's own colours, without the band's padding, for
// a page of several groups (the FAQ page), each with its own label (`eyebrow`).
// Every answer is in the page from the start, open or not.

export function Faq({
  title,
  items,
  eyebrow = "FAQ",
  light = false,
  firstOpen = true,
  id: anchor,
}: {
  title: ReactNode;
  items: [question: string, answer: ReactNode][];
  eyebrow?: string;
  light?: boolean;
  firstOpen?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState<number | null>(firstOpen ? 0 : null);
  const id = useId();
  const c = light
    ? { section: "scroll-mt-24 border-t border-line py-16 text-ink sm:py-20", label: "text-muted", rule: "bg-line", on: "text-ink", off: "text-muted hover:text-ink/80", answer: "text-muted" }
    : { section: "bg-[#121212] px-5 py-24 text-white sm:px-12 sm:py-32", label: "text-white/60", rule: "bg-white/12", on: "text-white", off: "text-white/55 hover:text-white/80", answer: "text-white/65" };
  return (
    // In the site's type: the mono label and the serif title on the left, the
    // questions on the right, on the 12-column grid.
    <section id={anchor} className={c.section}>
      <div className="mx-auto grid max-w-[80rem] items-start gap-12 lg:grid-cols-12 lg:gap-x-5">
        <div className="lg:col-span-5">
          <p className={`type-eyebrow pb-6 ${c.label}`}>{eyebrow}</p>
          <h2 className="type-display-sm">{title}</h2>
        </div>
        <div className="flex flex-col gap-6 lg:col-span-6 lg:col-start-7">
          {items.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q} className="flex flex-col gap-5">
                {i > 0 && <div className={`h-px ${c.rule}`} aria-hidden />}
                <div>
                  <h3>
                  <button
                    type="button"
                    id={`${id}-q${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`${id}-a${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center gap-3.5 text-left type-title"
                  >
                    <span className="relative h-3.5 w-3.5 shrink-0" aria-hidden>
                      {/* Minus when open, plus when closed. */}
                      <Sign plus={false} shown={isOpen} />
                      <Sign plus shown={!isOpen} />
                    </span>
                    <span className={`transition-colors duration-250 ${isOpen ? c.on : c.off}`}>{q}</span>
                  </button>
                  </h3>
                  <div
                    id={`${id}-a${i}`}
                    role="region"
                    aria-labelledby={`${id}-q${i}`}
                    className={`grid transition-[grid-template-rows] duration-350 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                  >
                    <div className="overflow-hidden">
                      <p className={`pt-4 pl-7 text-base leading-normal font-light ${c.answer}`}>{a}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Sign({ plus, shown }: { plus: boolean; shown: boolean }) {
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      className={`absolute inset-0 h-3.5 w-3.5 transition-[opacity,transform] motion-reduce:transition-none ${shown ? "scale-100 opacity-100 duration-200" : "scale-[0.85] opacity-0 duration-120"}`}
    >
      <path d="M2.1875 7H11.8125" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {plus && <path d="M7 2.1875V11.8125" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
