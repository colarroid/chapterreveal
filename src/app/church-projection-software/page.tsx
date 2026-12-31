import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/church-projection-software";

export const metadata = pageMetadata({
  title: "Church projection software for your projector or TV",
  description: `${APP_NAME} is church projection software that listens: it puts Bible verses, song lyrics and slides on your projector as they're said and sung. What you need, how to set it up, and free to start.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="Church projection software"
      heading="Church projection software that keeps up with the service."
      intro={
        <p>
          {APP_NAME} projects Bible verses, song lyrics and slides onto your church&apos;s projector or TV. It listens, so the verse goes up as the preacher says it and the lyrics move as the church sings, and one volunteer can run the whole service.
        </p>
      }
      sections={[
        {
          heading: "What you need for church projection.",
          body: (
            <>
              <p>
                Four things: a projector or a large TV, a computer that can use it as a second screen, the cable between them (usually HDMI), and a projector program made for church. For {APP_NAME}, add a microphone, or better, a feed from your sound
                desk, so it can hear the service.
              </p>
              <p>
                Any current Windows, Mac or Chromebook computer will do. {APP_NAME} runs in Chrome or Edge, so there&apos;s nothing to install and nothing to update on a Sunday morning.
              </p>
            </>
          ),
        },
        {
          heading: "Set up in four steps.",
          body: (
            <ol className="list-decimal space-y-3 pl-5">
              <li>Connect the projector and set your computer to extend its display, not duplicate it. The congregation then sees only the screen, never your controls.</li>
              <li>Create your church&apos;s account, choose your Bible translations and pick the microphone or sound desk feed.</li>
              <li>Press Project. The screen opens in its own window; move it onto the projector and it fills the screen.</li>
              <li>Press Start when the service begins. Turn on Live, and verses and lyrics go up as they&apos;re heard.</li>
            </ol>
          ),
        },
        {
          heading: "Why not just PowerPoint?",
          body: (
            <>
              <p>
                Slides work well for what you know in advance: notices, the order of service, the sermon&apos;s title. They can&apos;t help when the preacher turns to a passage nobody was told about, or the worship leader goes back to the chorus.
                Somebody has to type fast, in front of everyone.
              </p>
              <p>
                {APP_NAME} handles both. Import the PowerPoint, Google Slides or PDF you already have, and let it take care of{" "}
                <Link href="/bible-verse-projection" className={SOLUTION_LINK}>
                  the Bible verses
                </Link>{" "}
                and{" "}
                <Link href="/worship-lyrics-software" className={SOLUTION_LINK}>
                  the lyrics
                </Link>{" "}
                as they come.
              </p>
            </>
          ),
        },
        {
          heading: "Easy to read from the back row.",
          body: (
            <>
              <p>
                Projection fails most often on size and contrast. Keep the words large, use light text on a dark background or the reverse, and keep busy pictures out from behind the text. Long verses in {APP_NAME} split across slides instead of
                shrinking, and you choose the font, size, colours and background once for every service.
              </p>
              <p>
                Stand at the back before people arrive and read one verse and one chorus. Our{" "}
                <Link href="/blog/sunday-morning-church-projection-checklist" className={SOLUTION_LINK}>
                  Sunday morning projection checklist
                </Link>{" "}
                covers the rest.
              </p>
            </>
          ),
        },
        {
          heading: "The projector, every TV and the livestream.",
          body: (
            <p>
              Open the output on as many projectors, TVs and livestream computers as you need, on either plan. The livestream gets its own lower thirds on green for vMix and OBS, so people at home see the same verse without covering the preacher. Every
              church starts free with every feature and 8 hours of service time; see{" "}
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
          question: "What is church projection software?",
          answer: "It's the program that puts Bible verses, song lyrics, slides and notices on a church's projector or TV, while the operator sees the controls on their own screen.",
        },
        {
          question: "Which projector program is best for a small church?",
          answer: `One your volunteers can run without training, on the computer you already have. ${APP_NAME} is made for that: verses and lyrics go up as they're said and sung, and anyone can take over with a click.`,
        },
        {
          question: "How do I show the projector something different from my laptop?",
          answer: "Set the computer to extend its display instead of duplicating it. On Windows, press the Windows key and P, then choose Extend. On a Mac, open System Settings, then Displays. The projector then shows only the output window.",
        },
        {
          question: "Can we use a TV instead of a projector?",
          answer: "Yes. Anything that works as a second screen will do, and you can open the output on more than one screen.",
        },
        {
          question: "Is there free church projection software?",
          answer: `Yes. ${APP_NAME}'s Free plan has every feature, with 8 hours of service time and no card needed. Pro makes service time unlimited.`,
        },
      ]}
    />
  );
}
