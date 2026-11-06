import { BookOpen, CircleCheck, Mic, QrCode, ShieldCheck, Smartphone, Sparkles, UsersRound } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Faq } from "@/components/landing/faq";
import { Haze } from "@/components/landing/haze";
import { MemberPhone } from "@/components/landing/member-phone";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { APP_NAME } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Sermon summaries for your church members",
  description: `After the service, ${APP_NAME} drafts a summary of the sermon with its scriptures. Your pastor approves it, and members who scan your church's QR code can read it all week.`,
  path: "/sermon-summaries",
});

const STEPS = [
  { icon: Mic, title: "The sermon is captured", body: "While the service runs, the console already writes down what's said and shows the verses. Nothing extra for the media team to do." },
  { icon: Sparkles, title: "AI drafts the summary", body: "When the service ends, it writes a title, overview, key points and questions for the week, from what was preached, with the scriptures shown." },
  { icon: CircleCheck, title: "Your pastor approves", body: "The pastor, or an admin they choose, corrects it, names who preached and approves it. Nobody else sees it until then." },
  { icon: QrCode, title: "Members scan and read", body: "Put your church's QR code on the projector or a flyer. Members sign up once on their phone, and they're connected to your church." },
];

const FOR_WHOM = [
  {
    icon: ShieldCheck,
    title: "For pastors",
    points: [
      "Nothing reaches members until it's approved, and you can unpublish it at any time.",
      "The AI is told to stay with what was preached, and to leave out names, prayer requests and testimonies. You check that it did.",
      "Members read the approved summary. The full transcript stays with your church's team.",
    ],
  },
  {
    icon: Smartphone,
    title: "For members",
    points: [
      "Every approved sermon from your church, newest first, with nothing to install.",
      "The overview, key points and questions for the week, with each scripture written out.",
      "Save the sermons you want to come back to. Your saved list is private.",
    ],
  },
  {
    icon: UsersRound,
    title: "For media teams",
    points: [
      "It runs by itself after the service, with no extra work at the desk.",
      "A sermon stopped and started again is joined into one summary, and several services in a day are kept apart.",
      "View, download, show or project your QR code from the console.",
    ],
  },
];

const FAQ: [string, string][] = [
  [
    "Does anything go out without our pastor seeing it?",
    "No. Every summary starts as a draft that only your church's team can see. It reaches members only after your pastor, or an admin they choose, approves it, and it can be unpublished at any time.",
  ],
  [
    "How accurate is it?",
    "It's written by AI from a live transcript, so it can make mistakes, which is why a person always checks it first. The AI is told to stay with what was preached and not to add ideas of its own.",
  ],
  [
    "Can members read the full transcript?",
    "No. Members only read approved summaries and their scriptures. Transcripts stay with your church's media team.",
  ],
  [
    "How do members join?",
    `Your church has one link and QR code. Members scan it, create an account with their name, email and a password, and they're connected to your church. There's no app to install. They can delete their account at any time.`,
  ],
  [
    "When does it start for our church?",
    `Once your church has used ${APP_NAME} for 4 hours. After that, a summary is drafted after each service with a real sermon. Test sessions and sound checks are left out. It's on the Free and Pro plans.`,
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
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Sermon summaries", path: "/sermon-summaries" })} />
      <JsonLd data={FAQ_DATA} />
      <SiteHeader home />

      <main>
        <section className="relative isolate overflow-hidden bg-[#030d07] text-white">
          <Haze />
          <Reveal className="relative mx-auto grid max-w-[80rem] items-end gap-12 px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-44 lg:pb-20">
            <div className="lg:col-span-7">
              <h1 className="type-display">
                <Words text="The sermon doesn't end on Sunday." />
              </h1>
              <p className="reveal-fade mt-8 max-w-[34rem] type-body text-white/80" style={{ "--delay": "0.6s" } as CSSProperties}>
                After the service, {APP_NAME} drafts a summary of the sermon with its scriptures. Your pastor approves it, and your members read it on their phones all week.
              </p>
              <div className="reveal-fade mt-10 flex flex-wrap gap-2.5" style={{ "--delay": "0.8s" } as CSSProperties}>
                <StartLink className="type-button inline-flex h-[34px] items-center rounded-md bg-[#1ed760] px-3.5 text-black transition-transform duration-[var(--speed-md)] ease-[var(--ease-soft)] hover:scale-[1.03]" />
                <Link href="/contact" className={`${button} bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/18`}>
                  Talk to us
                </Link>
              </div>
            </div>
            <div className="reveal-fade lg:col-span-4 lg:col-start-9" style={{ "--delay": "0.5s" } as CSSProperties}>
              <MemberPhone />
            </div>
          </Reveal>
        </section>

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
          <div className="reveal-cascade mt-12 grid gap-2.5 lg:grid-cols-3" style={{ "--delay": "0.3s" } as CSSProperties}>
            {FOR_WHOM.map(({ icon: Icon, title, points }) => (
              <div key={title} className="rounded-[4px] bg-surface p-[18px]">
                <Icon size={19} />
                <h3 className="mt-8 type-title">{title}</h3>
                <ul className="mt-4 space-y-3 type-small text-muted">
                  {points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Reveal>

        {/* Where this is going. Said as a plan: none of it can be used yet. */}
        <section className="relative isolate overflow-hidden bg-[#030d07] text-white">
          <Haze />
          <Reveal className="relative mx-auto grid max-w-[80rem] gap-10 px-5 py-24 sm:px-12 sm:py-32 lg:grid-cols-12 lg:gap-x-5">
            <div className="lg:col-span-7">
              <p className="reveal-fade inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15" style={{ "--delay": "0s" } as CSSProperties}>
                <BookOpen size={13} /> Coming later
              </p>
              <h2 className="mt-6 type-display">
                <Words text="A companion for the season you're in." />
              </h2>
            </div>
            <div className="reveal-fade space-y-5 type-body text-white/80 lg:col-span-4 lg:col-start-9 lg:self-end" style={{ "--delay": "0.5s" } as CSSProperties}>
              <p>
                Every approved sermon adds to a library of what your own pastor has taught. We&apos;re working towards a companion that helps members find the sermons and scriptures that speak to what they&apos;re going through.
              </p>
              <p>It will point to your pastor&apos;s teaching and to scripture, and back to your pastor and church. It extends a pastor&apos;s care, and never replaces it.</p>
            </div>
          </Reveal>
        </section>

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
