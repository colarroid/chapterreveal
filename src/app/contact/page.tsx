import type { CSSProperties } from "react";
import { Haze } from "@/components/landing/haze";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { QuoteRotator } from "@/components/landing/trust";
import { APP_NAME, LEGAL, SOCIAL } from "@/lib/brand";
import { breadcrumbs, JsonLd, organization, pageMetadata } from "@/lib/seo";
import { ContactForm } from "./form";

export const metadata = pageMetadata({
  title: "Contact us: demos, questions and support for churches",
  description: `Questions about ${APP_NAME} for your church, a demo for your media team, or help with your account: send us a message and we'll reply by email.`,
  path: "/contact",
});

export default function ContactPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Contact us", path: "/contact" })} />
      <JsonLd data={organization()} />
      <SiteHeader />
      <main>
        {/* After parloa.com's contact page: a dark band (ours green), the
            serif headline and quotes from churches on the left, the form in a
            light card on the right; stacked on smaller screens. */}
        <section className="relative isolate overflow-hidden bg-[#030d07] text-white">
          <Haze />
          <Reveal className="relative mx-auto grid max-w-[80rem] gap-12 px-5 pt-32 pb-20 sm:px-12 sm:pt-40 lg:grid-cols-12 lg:gap-x-5 lg:pt-48 lg:pb-32">
            <div className="lg:col-span-5">
              <h1 className="type-display">
                <Words text="We want to hear from you." />
              </h1>
              <p className="reveal-fade mt-6 max-w-[28rem] type-body text-white/70" style={{ "--delay": "0.6s" } as CSSProperties}>
                A demo for your media team, a question about plans, or help on a Sunday morning. Send a message, or email{" "}
                <a href={`mailto:${LEGAL.contactEmail}`} className="text-white underline underline-offset-2">
                  {LEGAL.contactEmail}
                </a>
                . For news and updates, follow us on{" "}
                {SOCIAL.map((s, i) => (
                  <span key={s.url}>
                    {i > 0 && (i === SOCIAL.length - 1 ? " and " : ", ")}
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-2">
                      {s.name}
                    </a>
                  </span>
                ))}
                .
              </p>
              <div className="reveal-fade mt-12 lg:mt-16" style={{ "--delay": "0.9s" } as CSSProperties}>
                <QuoteRotator />
              </div>
            </div>
            <div className="reveal-fade lg:col-span-6 lg:col-start-7" style={{ "--delay": "0.3s" } as CSSProperties}>
              <div className="rounded-[10px] bg-bg p-6 text-ink shadow-pop sm:p-[42px]">
                <h2 className="font-serif text-[28px] leading-[1.15] font-[440] tracking-[-0.01em] sm:text-[32px]">Send us a message.</h2>
                <p className="mt-3 mb-8 type-small text-muted">Fields marked * are needed. We&apos;ll reply by email.</p>
                <ContactForm />
              </div>
            </div>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
