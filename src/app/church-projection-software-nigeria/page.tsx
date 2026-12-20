import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/church-projection-software-nigeria";

export const metadata = pageMetadata({
  title: "Church projection software for Nigerian churches",
  description: `${APP_NAME} projects Bible verses and worship lyrics automatically as they're preached and sung, priced in naira, built for unreliable power and internet. Free to start, nothing to install.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="Church projection software in Nigeria"
      heading="Church projection software for Nigerian churches."
      intro={
        <p>
          {APP_NAME} is used every week by churches in Nigeria to put Bible verses and worship lyrics on screen as they&apos;re preached and sung. It&apos;s priced in naira, needs nothing installed, and keeps working when the network doesn&apos;t.
        </p>
      }
      sections={[
        {
          heading: "Built for how we preach.",
          body: (
            <>
              <p>
                Sermons move fast: a reference said halfway through a sentence, &ldquo;turn with me to&hellip;&rdquo;, a verse quoted from memory, a passage read with the congregation, a switch to another translation. {APP_NAME} follows all of it and
                puts the verse up in under a second, so the media desk is never two verses behind.
              </p>
              <p>
                Worship is the same: the leader repeats a chorus or starts a song that wasn&apos;t planned, and the lyrics follow the singing. Read more about{" "}
                <Link href="/bible-verse-projection" className={SOLUTION_LINK}>
                  verse projection
                </Link>{" "}
                and{" "}
                <Link href="/worship-lyrics-software" className={SOLUTION_LINK}>
                  lyrics
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          heading: "When the network is slow or drops.",
          body: (
            <p>
              Bible translations are kept on the computer after first use, so you can still find and show any verse if the connection drops. Listening reconnects on its own when the network is back and catches up on what was said. A service that&apos;s
              forgotten stops listening by itself after a silence, so nothing runs all week.
            </p>
          ),
        },
        {
          heading: "Priced in naira.",
          body: (
            <p>
              Every church starts on the Free plan with every feature and 8 hours of service time, with no card needed. When you&apos;re ready for every Sunday and midweek service, Pro makes service time unlimited. Prices are set in naira for Nigerian
              churches, not tied to the exchange rate. See{" "}
              <Link href="/pricing" className={SOLUTION_LINK}>
                pricing
              </Link>
              .
            </p>
          ),
        },
        {
          heading: "Any volunteer can run it.",
          body: (
            <p>
              Press Start and verses and lyrics go up by themselves; anyone on the team can take over with a click. It runs in Chrome or Edge on the computer you already have, sends the output full screen to the projector, and has lower-third outputs on
              green for the livestream in vMix or OBS.
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "Can we pay in naira?",
          answer: "Yes. Prices for Nigerian churches are set in naira, not converted from dollars.",
        },
        {
          question: "Does it work with poor internet?",
          answer: "Yes. Bibles stay on the computer after first use, so verses still work offline, and listening reconnects and catches up by itself when the network returns.",
        },
        {
          question: "Do we need to install anything?",
          answer: "No. It runs in the browser on any Windows, Mac or Chromebook computer. Chrome or Edge work best.",
        },
      ]}
    />
  );
}
