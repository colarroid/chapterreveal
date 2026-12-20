import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/propresenter-alternative";

export const metadata = pageMetadata({
  title: "A ProPresenter alternative for smaller media teams",
  description: `Looking for a ProPresenter alternative? ${APP_NAME} projects Bible verses and lyrics automatically as they're preached and sung, runs in the browser and is free to start. Built for volunteer media teams.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="ProPresenter alternative"
      heading="A ProPresenter alternative for volunteer media teams."
      intro={
        <>
          <p>
            ProPresenter is powerful live production software, used by churches with large productions and trained teams. {APP_NAME} is built for the other end: a volunteer at the media desk, a projector and a livestream, with the verses and lyrics
            going up as they&apos;re said and sung.
          </p>
          <p className="text-muted text-sm">ProPresenter is a trademark of Renewed Vision. {APP_NAME} isn&apos;t affiliated with it.</p>
        </>
      }
      sections={[
        {
          heading: "The main difference.",
          body: (
            <>
              <p>
                ProPresenter is an installed program for Mac and Windows, licensed per computer or by subscription, with deep production features: many screens, layers, timecode and stage displays. Its power comes with a learning curve, and an
                operator chooses each slide.
              </p>
              <p>
                {APP_NAME} listens to the service. A reference said by the preacher, or a verse quoted from memory, is on screen in under a second, and the lyrics follow the singing. Anything uncertain waits for the operator, so a new volunteer can run a
                service on their first Sunday. See{" "}
                <Link href="/worship-lyrics-software" className={SOLUTION_LINK}>
                  how lyrics follow the singing
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          heading: "Side by side.",
          body: (
            <ul className="list-disc space-y-3 pl-5">
              <li>
                <span className="text-ink">Install:</span> ProPresenter installs on each computer. {APP_NAME} runs in the browser; the team signs in anywhere.
              </li>
              <li>
                <span className="text-ink">Running a service:</span> ProPresenter is driven by the operator. {APP_NAME} puts verses and lyrics up itself, and every part also works by hand.
              </li>
              <li>
                <span className="text-ink">Livestream:</span> both feed a livestream. {APP_NAME} has full-screen and lower-third outputs on green for vMix and OBS.
              </li>
              <li>
                <span className="text-ink">Price:</span> ProPresenter is licensed per computer or by subscription. {APP_NAME} has a Free plan with every feature and 8 hours of service time; Pro is unlimited.
              </li>
            </ul>
          ),
        },
        {
          heading: "When ProPresenter may suit you better.",
          body: (
            <p>
              Large productions with many screens, timecode, stage displays and a trained production team get a lot from ProPresenter. {APP_NAME} is for churches that want the screen to keep up with the preacher without that team.
            </p>
          ),
        },
        {
          heading: "Getting started.",
          body: (
            <p>
              Import your PowerPoint, Google Slides or PDF presentations, add your songs, choose your Bible translations and connect the sound desk feed. Try it on a real service on the Free plan. See{" "}
              <Link href="/pricing" className={SOLUTION_LINK}>
                pricing
              </Link>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "Is there a free alternative to ProPresenter?",
          answer: `${APP_NAME}'s Free plan has every feature, with 8 hours of service time and no card needed. Pro makes service time unlimited.`,
        },
        {
          question: `Does ${APP_NAME} work with vMix and OBS?`,
          answer: "Yes. Scripture and lyrics have full-screen and lower-third outputs on green, each at a fixed private address.",
        },
        {
          question: "Can a new volunteer run it?",
          answer: "Yes. Press Start and verses and lyrics go up as they're said and sung; anything uncertain waits for a click.",
        },
      ]}
    />
  );
}
