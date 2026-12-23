"use client";

import { WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { ArrowUpRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { WHATSAPP, whatsappLink } from "@/lib/brand";
import { ContactForm } from "./form";

/** The card for whoever opened the page: "Book a demo" links to /contact?for=demo. */
export function ContactCardForLink() {
  return <ContactCard demo={useSearchParams().get("for") === "demo"} />;
}

export function ContactCard({ demo = false }: { demo?: boolean }) {
  return (
    <>
      {/* The quick way: a chat on WhatsApp. The form below is for everything else. */}
      {WHATSAPP && (
        <>
          <a
            href={demo ? whatsappLink(undefined, "I'd like a demo for my church.") : whatsappLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-10 bg-surface p-4 transition-colors duration-[var(--speed-md)] hover:bg-surface-2"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#25d366] text-white">
              <WhatsappLogo size={26} weight="fill" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base leading-[1.3] font-medium">{demo ? "Book it on WhatsApp" : "Chat with us on WhatsApp"}</span>
              <span className="mt-1 block type-small text-muted">The quickest way to reach the team.</span>
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-bg transition-transform duration-[var(--speed-md)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
              <ArrowUpRight size={17} aria-hidden />
            </span>
          </a>
          <div className="my-7 flex items-center gap-4" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="type-eyebrow text-muted">or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}
      <h2 className="font-serif text-[28px] leading-[1.15] font-[440] tracking-[-0.01em] sm:text-[32px]">{demo ? "Book a demo." : "Send us a message."}</h2>
      <p className="mt-3 mb-8 type-small text-muted">{demo ? "Tell us when suits you, and we'll email to agree a time. Fields marked * are needed." : "Fields marked * are needed. We'll reply by email."}</p>
      <ContactForm demo={demo} />
    </>
  );
}
