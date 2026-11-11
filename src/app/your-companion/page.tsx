import { CircleCheck, Mic, QrCode, Sparkles } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CompanionPreview } from "@/components/landing/companion-preview";
import { Faq } from "@/components/landing/faq";
import { InChargeCards } from "@/components/landing/in-charge-cards";
import { LoginCards } from "@/components/landing/login-cards";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { APP_NAME } from "@/lib/brand";
import { portalUrl } from "@/lib/portal";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Sermon summaries for your church members",
  description: `After the service, ${APP_NAME} drafts a summary of the sermon with its scriptures. The pastor approves it, and members who scan your church's QR code can read it all week.`,
  path: "/your-companion",
});

const STEPS = [
  { icon: Mic, title: "The sermon is captured", body: "While the service runs, the console already writes down what's said and shows the verses. Nothing extra for the media team to do." },
  { icon: Sparkles, title: "AI drafts the summary", body: "When the service ends, it writes a title, overview, key points and questions for the week, from what was preached, with the scriptures shown." },
  { icon: CircleCheck, title: "Your pastor approves", body: "Your church admin corrects it, names who preached and approves it. Nobody else sees it until then." },
  { icon: QrCode, title: "Members scan and read", body: "Put your church's QR code on the projector or a flyer. Members sign up once on their phone, and they're connected to your church." },
];

const FAQ: [string, string][] = [
  [
    "Does anything go out without our pastor seeing it?",
    "No. Every summary starts as a draft that only your church's team can see. It reaches members only after your church admin approves it, and it can be unpublished at any time.",
  ],
  [
    "How accurate is it?",
    "It's summarized by AI from a live transcript, and your pastor always checks it before members can read it.",
  ],
  [
    "Can members read the full transcript?",
    "No. Members only read approved summaries and their scriptures. Transcripts stay with your church's media team.",
  ],
  [
    "How do members join?",
    `Your church shares its own sign-up link and QR code with its members. They open the link or scan the code, create an account with their name, email and a password, and they're connected to your church. There's no app to install. They can delete their account at any time.`,
  ],
  [
    "When is a summary written?",
    "After each service with a real sermon. Test sessions and sound checks are left out. It's on the Free and Pro plans.",
  ],
  [
    "Is the companion available now?",
    "Not yet. It's what we're working towards. Today, members read their church's approved sermons, and that's the foundation it will be built on.",
  ],
];

const FAQ_DATA = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function SermonSummariesPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Sermon summaries", path: "/your-companion" })} />
      <JsonLd data={FAQ_DATA} />
      <SiteHeader light />

      <main>
        {/* After parloa.com/events: a tall light header, the headline at the foot on the left, the words beside its last line. */}
        <section className="bg-bg text-ink">
          <Reveal className="mx-auto flex min-h-svh max-w-[80rem] flex-col justify-end gap-6 px-5 pb-12 sm:px-12 lg:grid lg:min-h-0 lg:grid-cols-12 lg:items-end lg:gap-x-5 lg:pt-[17.4rem] lg:pb-[5.4rem]">
            <div className="lg:col-span-7">
              <p className="reveal-fade type-eyebrow text-muted">
                Introducing Companion · <time dateTime="2026-11-08">8 November 2026</time>
              </p>
              <h1 className="mt-5 font-serif text-[46px] leading-[1.05] font-[440] tracking-[-0.01em] sm:text-[60px] lg:text-[clamp(3.75rem,5.14vw,4.625rem)]">
                <Words text="Every sermon, in one place for your members." />
              </h1>
            </div>
            <div className="reveal-fade lg:col-span-4 lg:col-start-9" style={{ "--delay": "0.6s" } as CSSProperties}>
              <p className="type-body text-ink/80">
                Sermon summaries for your church members, written after every service with their scriptures. The pastor approves each one, and members read it on their phones all week.
              </p>
              {/* Already with us: members to their sermons, pastors to the summaries waiting for them. */}
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link href="/companion" className="type-button inline-flex h-[34px] items-center rounded-md bg-ink px-3.5 text-bg transition-opacity duration-[var(--speed-md)] hover:opacity-85">
                  Members log in
                </Link>
                <a href={portalUrl("/login")} className="type-button inline-flex h-[34px] items-center rounded-md bg-surface px-3.5 text-ink transition-colors duration-[var(--speed-md)] hover:bg-surface-2">
                  Pastors log in
                </a>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Where this is going. Said as a plan: none of it can be used yet. */}
        <CompanionPreview />

        <Reveal as="section" className="mx-auto max-w-[80rem] px-5 pt-24 sm:px-12 sm:pt-32">
          <h2 className="type-display max-w-[46rem]">
            <Words text="From the pulpit to their pocket, in four steps." />
          </h2>
          <ol className="reveal-cascade mt-12 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" style={{ "--delay": "0.3s" } as CSSProperties}>
            {STEPS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-[4px] bg-surface p-[18px]">
                <Icon size={19} />
                <h3 className="mt-8 type-title">{title}</h3>
                <p className="mt-3 type-small text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal as="section" className="mx-auto max-w-[80rem] px-5 py-24 sm:px-12 sm:py-32">
          <h2 className="type-display max-w-[46rem]">
            <Words text="Built so your pastor stays in charge." />
          </h2>
          <p className="reveal-fade mt-6 max-w-[47rem] type-body text-ink/80" style={{ "--delay": "0.2s" } as CSSProperties}>
            Your members only ever read what your church has checked and approved.
          </p>
          <div className="reveal-fade mt-9" style={{ "--delay": "0.3s" } as CSSProperties}>
            <InChargeCards />
          </div>
        </Reveal>

        <LoginCards />

        <div className="mx-auto max-w-[80rem] px-5 sm:px-12">
          <Faq light title="Questions churches ask." items={FAQ} />
        </div>
      </main>

      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
