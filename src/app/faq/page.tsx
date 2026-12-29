import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Faq } from "@/components/landing/faq";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { StartLink } from "@/components/landing/start-link";
import { APP_NAME } from "@/lib/brand";
import { FREE_SERVICE_HOURS } from "@/lib/plans";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "FAQ: how ReedArk puts verses and lyrics on screen",
  description: `Answers about ${APP_NAME}: how it hears Bible references, which translations it has, how lyrics follow the singing, projector and livestream setup, and privacy.`,
  path: "/faq",
});

// Every answer is plain text, in the page as it loads (open or not).
// The same text goes into the FAQPage data for search engines. Questions
// about plans and prices live on /pricing, so they aren't repeated here.
interface Group {
  id: string;
  title: string;
  items: [string, string][];
}

const GROUPS: Group[] = [
  {
    id: "getting-started",
    title: "Getting started",
    items: [
      [
        `What is ${APP_NAME}?`,
        `${APP_NAME} is AI church presentation and Bible projection software for church media teams. It listens to the sermon and the singing, then puts Bible verses and song lyrics on your projector and livestream as they're said and sung. It runs in the browser with nothing to install, and every part also works by hand. Slides, announcements, countdowns and green-screen outputs for vMix and OBS are included. The Free plan has every feature and ${FREE_SERVICE_HOURS} hours of service time; Pro is unlimited.`,
      ],
      [
        `How long does it take to set up ${APP_NAME}?`,
        "A few minutes. Create your church's account, choose your Bible translations, connect the sound desk feed and open the output on the projector. There's nothing to install.",
      ],
      [
        "Which computer and browser do we need?",
        "Any Windows, Mac or Chromebook computer with a current browser. Chrome or Edge work best. Open the console on the media desk computer and the output on whichever screens need it.",
      ],
      [
        "How does it hear the service?",
        "Through a microphone or, better, a feed from your sound desk into the computer. For song lyrics to follow along, the feed should include the singers' mics, not only the preacher's: ask your sound person for a mix (an aux or matrix output) with both. The console shows the level and warns you if the sound goes silent or clips.",
      ],
      [
        "Can our whole media team use it?",
        "Yes. Admins invite the team with single-use codes; admins manage the church and operators run the service. There's no limit on team members.",
      ],
    ],
  },
  {
    id: "scripture",
    title: "Scripture",
    items: [
      [
        "How does it know which verse the preacher means?",
        `It listens for references however they're said: "John 3:16", "John chapter three verse sixteen", "Psalm one nineteen", ranges and lists. It also recognises verses read or quoted from memory, by their words, when no reference is said.`,
      ],
      [
        "Does it keep up when the preacher moves through a passage?",
        `Yes. It remembers where the preacher is, so "verse 17", "go down to verse 20" and "next verse" all work without the book being said again.`,
      ],
      [
        "Will it ever put up the wrong verse?",
        "Auto only puts up references it's sure of. Anything less clear waits in the console for the operator to click. A reference that doesn't exist, like 2 Peter chapter 4, is never projected; the operator sees a note instead.",
      ],
      [
        "Can we choose verses by hand instead?",
        `Yes. Turn Auto off and every heard reference waits for a click. You can also type a short search such as "jn 3 16" and step through verses with the arrow keys.`,
      ],
    ],
  },
  {
    id: "translations",
    title: "Translations and word study",
    items: [
      [
        "Which Bible translations are available?",
        "Popular translations including KJV, NKJV, NLT, ASV, BSB and Young's Literal, among others. Each one shows its publisher's credit line on screen.",
      ],
      [
        "Can the preacher switch translations mid-sermon?",
        `Yes. When the preacher asks for one, "give me the New Living Translation", say, the verse switches there and then. Star the translations your church uses to keep them at the top.`,
      ],
      [
        "Can we show the Hebrew or Greek behind a word?",
        "Yes. Click a word in the verse to put its Hebrew or Greek on screen: the word as written, how it's said and what it means.",
      ],
    ],
  },
  {
    id: "worship",
    title: "Worship and lyrics",
    items: [
      [
        "How do lyrics follow the singing?",
        "It listens to the worship and moves the lyrics line by line as they're sung. If you'd rather decide, set it to suggest the next slide and you put it up.",
      ],
      [
        "Where do the songs come from?",
        "A shared library of worship songs, plus your church's own. Paste lyrics from anywhere and they're split into clean slides, and a playlist for Sunday tells it which songs to listen for first.",
      ],
      [
        "What if the choir sings different words?",
        "Double-click a slide to change it for today's service. The library copy stays as it is.",
      ],
    ],
  },
  {
    id: "screens",
    title: "Screens and livestream",
    items: [
      [
        "How do we get it on the projector?",
        "Press Project and the output opens full screen on the projector, with no address bar showing. The preview in the console shows exactly what the room sees.",
      ],
      [
        "Does it work with vMix and OBS?",
        "Yes. Scripture and lyrics have full-screen and lower-third outputs on green, ready to key. Give each output a fixed private address so it never needs setting up again.",
      ],
      [
        "Can we show slides and videos too?",
        "Yes. Import a PowerPoint, Google Slides deck or PDF, make text and picture slides, play videos, and show countdowns or the time, all from the same console.",
      ],
    ],
  },
  {
    id: "privacy",
    title: "Privacy and reliability",
    items: [
      [
        "Who can see our service transcripts?",
        `Your church's team, and the ${APP_NAME} team, who use them to support you and improve ${APP_NAME}. Other churches never see them. Each service's transcript is kept in its history, with every verse shown marked where it was said. ${APP_NAME} keeps the text, never the audio.`,
      ],
      [
        "What happens if someone forgets to end the service?",
        "It stops listening on its own after the length of silence you choose, so a forgotten service doesn't run all week.",
      ],
      [
        "Does it work on slow or unreliable internet?",
        "Yes. Each translation is kept on the computer after first use, so search and verses keep working through a dropped connection. Listening reconnects by itself and the transcript is sent when the connection is back.",
      ],
    ],
  },
];

const FAQ_DATA = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: GROUPS.flatMap((g) => g.items).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  const link = "underline decoration-line underline-offset-4 transition-colors hover:decoration-ink";
  const a = (href: string, text: ReactNode) => (
    <Link href={href} className={link}>
      {text}
    </Link>
  );
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "FAQ", path: "/faq" })} />
      <JsonLd data={FAQ_DATA} />
      <SiteHeader light />

      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <h1 className="type-hero">
            <Words text="Frequently asked questions." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px]" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body">
            How {APP_NAME} works on a Sunday, from the first reference to the last song. Questions about plans and prices are on the {a("/pricing", "pricing page")}.
          </p>
          {/* Jump to a group. */}
          <nav aria-label="Question groups" className="mt-8 flex flex-wrap gap-2">
            {GROUPS.map(({ id, title }) => (
              <a key={id} href={`#${id}`} className={`${button} bg-surface text-ink hover:bg-surface-2`}>
                {title}
              </a>
            ))}
          </nav>
        </div>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-24 px-5 pt-12 pb-28 sm:px-12 sm:pt-16">
        {/* Each group in the pricing page's question style, on light: the group's
            name on the left, its questions on the right, the first group's first
            answer open. */}
        <div>
          {GROUPS.map(({ id, title, items }, g) => (
            <Faq key={id} id={id} light title={`${title}.`} items={items} firstOpen={g === 0} />
          ))}
        </div>

        <Reveal as="section" className="grid gap-6 border-t border-line pt-24 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-7">
            <Words text="Still have a question?" />
          </h2>
          <div className="reveal-fade lg:col-span-4 lg:col-start-9 lg:self-end" style={{ "--delay": "0.5s" } as CSSProperties}>
            <p className="type-body text-muted">
              {a("/contact", "Contact the team")} and we&apos;ll answer it, see {a("/features", "every feature in detail")}, or read {a("/about", `why we built ${APP_NAME}`)}. Free includes {FREE_SERVICE_HOURS} hours of service time, with no card.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <StartLink className={`${button} bg-ink text-bg hover:opacity-90`} />
              <Link href="/contact" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
                Contact us
              </Link>
            </div>
          </div>
        </Reveal>
      </main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
