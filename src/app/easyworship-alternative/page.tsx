import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/easyworship-alternative";

export const metadata = pageMetadata({
  title: "An EasyWorship alternative that listens to the service",
  description: `Looking for an EasyWorship alternative? ${APP_NAME} puts Bible verses and lyrics on screen as they're preached and sung, runs in the browser with nothing to install, and is free to start.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="EasyWorship alternative"
      heading="An EasyWorship alternative that listens."
      intro={
        <>
          <p>
            EasyWorship is established presentation software that many churches know well. {APP_NAME} takes a different approach: instead of the operator finding each verse and slide, it listens to the service and puts them up as they&apos;re said
            and sung.
          </p>
          <p className="text-muted text-sm">EasyWorship is a trademark of its owner. {APP_NAME} isn&apos;t affiliated with it.</p>
        </>
      }
      sections={[
        {
          heading: "The main difference.",
          body: (
            <>
              <p>
                EasyWorship is an installed program for Windows and Mac, sold as a subscription. Like most church presentation software, it&apos;s built around an operator choosing what goes on screen: finding the reference, picking the song,
                advancing each slide.
              </p>
              <p>
                {APP_NAME} hears the sermon and the worship. When the preacher says a reference, or quotes a verse, it&apos;s on screen in under a second; the lyrics move as they&apos;re sung. The operator watches, steps in and stays in control: Auto
                only puts up what it&apos;s sure of. See{" "}
                <Link href="/bible-verse-projection" className={SOLUTION_LINK}>
                  how verse projection works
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
                <span className="text-ink">Install:</span> EasyWorship installs on a computer. {APP_NAME} runs in Chrome or Edge, so the team signs in from any computer.
              </li>
              <li>
                <span className="text-ink">Verses:</span> in EasyWorship the operator finds them. {APP_NAME} hears references, follow-ups and verses quoted from memory, and the operator can also search by hand.
              </li>
              <li>
                <span className="text-ink">Lyrics:</span> in EasyWorship the operator advances them. In {APP_NAME} they follow the singing, or wait as suggestions.
              </li>
              <li>
                <span className="text-ink">Price:</span> EasyWorship is a paid subscription with a free trial. {APP_NAME} has a Free plan with every feature and 8 hours of service time; Pro is unlimited.
              </li>
            </ul>
          ),
        },
        {
          heading: "When EasyWorship may suit you better.",
          body: (
            <p>
              If your church relies on SongSelect integration or on a production workflow built in EasyWorship over years, and the media desk is always fully staffed, staying may make sense. {APP_NAME} is for churches that want the screen to keep up
              with the preacher without a specialist at the desk.
            </p>
          ),
        },
        {
          heading: "Moving over.",
          body: (
            <p>
              Import your PowerPoint, Google Slides or PDF presentations, paste or add your songs to your church&apos;s library, choose your Bible translations, and you&apos;re ready. Try it on a real Sunday on the Free plan. See{" "}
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
          question: `Can ${APP_NAME} replace EasyWorship?`,
          answer: `For most churches, yes: scripture, lyrics, slides, videos, countdowns and livestream outputs are all in one console. The difference is that ${APP_NAME} listens and puts verses and lyrics up as they're said and sung.`,
        },
        {
          question: "Can we bring our presentations across?",
          answer: "Yes. Import PowerPoint, Google Slides or PDF presentations; each page becomes a slide.",
        },
        {
          question: "Is it free to try?",
          answer: "Yes. The Free plan has every feature and 8 hours of service time, with no card needed.",
        },
      ]}
    />
  );
}
