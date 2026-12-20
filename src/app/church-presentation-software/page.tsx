import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/church-presentation-software";

export const metadata = pageMetadata({
  title: "Church presentation software that follows the service",
  description: `${APP_NAME} is church presentation software that listens: Bible verses on screen as they're preached, lyrics that follow the singing, slides, countdowns and livestream outputs. In the browser, free to start.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="Church presentation software"
      heading="Church presentation software that follows the service."
      intro={
        <p>
          {APP_NAME} puts Bible verses, worship lyrics and slides on your projector and livestream. Unlike most presentation software, it listens: the verse is up as the preacher says it, and the lyrics move as the congregation sings. Every part also works
          by hand.
        </p>
      }
      sections={[
        {
          heading: "What church presentation software does.",
          body: (
            <>
              <p>
                Church presentation software shows what the congregation needs to see during a service: the scripture being preached, the words of the songs, notices, countdowns and the occasional video. It sends them to the projector or TV in the
                room, and often to the livestream as well.
              </p>
              <p>
                In most churches, a volunteer runs it from the media desk. They listen for each reference, type it in, find the right translation and put it on screen, then follow the worship leader slide by slide. It works, but it depends on one
                person keeping up with the preacher, every week.
              </p>
            </>
          ),
        },
        {
          heading: "Where it's different.",
          body: (
            <>
              <p>
                {APP_NAME} hears the service through a microphone or a feed from your sound desk. When the preacher says &ldquo;John chapter three verse sixteen&rdquo;, &ldquo;Psalm one nineteen&rdquo; or &ldquo;go down to verse twenty&rdquo;, the
                verse goes up in under a second. Verses read or quoted from memory are recognised by their words. During worship, the lyrics move line by line as they&apos;re sung.
              </p>
              <p>
                The operator stays in charge. Auto only puts up what it&apos;s sure of; anything less clear waits in the console for a click. Turn Auto off and every heard reference waits for you. See{" "}
                <Link href="/bible-verse-projection" className={SOLUTION_LINK}>
                  how verse projection works
                </Link>{" "}
                and{" "}
                <Link href="/worship-lyrics-software" className={SOLUTION_LINK}>
                  how lyrics follow the singing
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          heading: "Everything the media desk needs.",
          body: (
            <>
              <p>
                One console replaces the usual stack of a Bible program, a lyrics program, PowerPoint and livestream titles. Import PowerPoint, Google Slides or PDF presentations, make text and picture slides, play videos from the computer, and show
                countdowns or the time.
              </p>
              <p>
                For the livestream there are full-screen and lower-third outputs on green, ready to key in vMix or OBS. Popular Bible translations are included, among them KJV, NKJV, NLT, ASV and BSB, and the preacher can switch translation by asking
                for it. A click on a word shows its Hebrew or Greek.
              </p>
            </>
          ),
        },
        {
          heading: "Nothing to install.",
          body: (
            <p>
              {APP_NAME} runs in the browser on any Windows, Mac or Chromebook computer; Chrome or Edge work best. Your whole media team can sign in from any computer and carry on where they left off. Bibles are kept on the computer after first use, so
              verses still work if the internet drops. Every feature is on the Free plan, with 8 hours of service time; Pro is unlimited. See{" "}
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
          question: "What is the best church presentation software for a small media team?",
          answer: `The one your volunteers can run without training. ${APP_NAME} is built for that: it puts verses and lyrics up as they're said and sung, so one person can run the whole service, and anyone can take over with a click.`,
        },
        {
          question: "Is there free church presentation software?",
          answer: `Yes. ${APP_NAME}'s Free plan has every feature, with 8 hours of service time and no card needed. Pro makes service time unlimited.`,
        },
        {
          question: "Do we need a powerful computer?",
          answer: "No. Any current Windows, Mac or Chromebook computer with Chrome or Edge, plus a microphone or a feed from the sound desk.",
        },
        {
          question: "Does it work with our livestream?",
          answer: "Yes. Scripture and lyrics have full-screen and lower-third outputs on green for vMix and OBS, each with a fixed private address.",
        },
      ]}
    />
  );
}
