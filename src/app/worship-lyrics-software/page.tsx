import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/worship-lyrics-software";

export const metadata = pageMetadata({
  title: "Lyrics projection software that follows the singing",
  description: `Lyrics projection software for churches: ${APP_NAME} puts worship lyrics on the projector and livestream and moves them line by line as the congregation sings. A shared song library, or add your own.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="Lyrics projection software"
      heading="Worship lyrics that follow the singing."
      intro={
        <p>
          {APP_NAME} is lyrics projection software that listens to the worship and moves the words as they&apos;re sung, so they are on screen before the congregation needs them. Prefer to decide? Let it suggest the next slide and you put it up.
        </p>
      }
      sections={[
        {
          heading: "No more guessing the next verse.",
          body: (
            <p>
              Worship rarely follows the order on paper. The leader repeats a chorus, goes back to the bridge or starts a song nobody planned. {APP_NAME} hears where the singing is and keeps the screen with it, line by line. For it to follow, the feed
              should include the singers&apos; mics, not only the preacher&apos;s: ask your sound person for a mix with both.
            </p>
          ),
        },
        {
          heading: "Every song, ready.",
          body: (
            <>
              <p>
                Start from a shared library of worship songs and add your church&apos;s own. Search by title or any line. Not in the library? Search the web by title or a line you remember, and the words come in as slides for you to check. Or paste
                lyrics from anywhere: they&apos;re split into clean slides with the extra text taken out.
              </p>
              <p>Plan Sunday&apos;s set as a playlist, and it listens for those songs first. If the choir sings different words, double-click a slide to change it for today; the library copy stays as it is.</p>
            </>
          ),
        },
        {
          heading: "On the projector and the livestream.",
          body: (
            <p>
              Design the lyrics your way: fonts, colours, size and position, pictures, videos or moving backgrounds, and lyric transitions. Send them full screen to the projector, and as a lower third on green to vMix or OBS for the livestream. Scripture
              and slides run from the same console: see{" "}
              <Link href="/church-presentation-software" className={SOLUTION_LINK}>
                church presentation software
              </Link>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How does lyrics projection software know where we are in a song?",
          answer: `${APP_NAME} listens to the singing through your sound desk feed and matches it to the song's lines, moving the slide as each line is sung.`,
        },
        {
          question: "Can we use our own songs?",
          answer: "Yes. Add your church's songs, paste lyrics from anywhere, or find a song online by its title or a line. Your songs stay your church's own.",
        },
        {
          question: "Can lyrics go to our livestream?",
          answer: "Yes. Lyrics have a lower-third output on green, ready to key in vMix or OBS, alongside the full-screen output for the projector.",
        },
      ]}
    />
  );
}
