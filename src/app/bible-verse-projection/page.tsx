import Link from "next/link";
import { SOLUTION_LINK, SolutionPage } from "@/components/landing/solution-page";
import { APP_NAME } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";

const PATH = "/bible-verse-projection";

export const metadata = pageMetadata({
  title: "Bible presentation software: verses on screen as they're preached",
  description: `Bible software for church presentation: ${APP_NAME} projects Bible verses on screen as the preacher says them, in under a second. It hears "John 3:16", "verse 17" and verses quoted from memory.`,
  path: PATH,
});

export default function Page() {
  return (
    <SolutionPage
      path={PATH}
      crumb="Bible presentation software"
      heading="Bible verses on screen as they're preached."
      intro={
        <p>
          {APP_NAME} is Bible presentation software for churches. It listens to the sermon and projects each Bible verse on screen the moment it&apos;s said: references, follow-ups like &ldquo;verse seventeen&rdquo;, and verses quoted from memory. No typing, no racing the preacher.
        </p>
      }
      sections={[
        {
          heading: "How it hears a reference.",
          body: (
            <>
              <p>
                Preachers say references in many ways: &ldquo;John 3:16&rdquo;, &ldquo;John chapter three verse sixteen&rdquo;, &ldquo;Psalm one nineteen&rdquo;, &ldquo;Romans eight, twenty-eight to thirty&rdquo;, or a list of verses in one
                breath. {APP_NAME} understands them all, including ranges and lists, and joins a reference back together when the preacher pauses in the middle of it.
              </p>
              <p>
                It also remembers where the preacher is. &ldquo;Verse seventeen&rdquo;, &ldquo;go down to verse twenty&rdquo; and &ldquo;next verse&rdquo; follow on without the book being said again, and a passage read aloud moves verse by verse as
                it&apos;s read.
              </p>
            </>
          ),
        },
        {
          heading: "Verses quoted from memory.",
          body: (
            <p>
              Many verses are quoted, not announced: &ldquo;for God so loved the world&hellip;&rdquo;. {APP_NAME} recognises scripture from its words, so a verse quoted with no reference can still go up, or wait as a suggestion for the operator.
            </p>
          ),
        },
        {
          heading: "The right translation.",
          body: (
            <p>
              Choose the translations your church uses, among them KJV, NKJV, NLT, ASV, BSB and Young&apos;s Literal, each with its publisher&apos;s credit line. When the preacher says &ldquo;give me the New Living Translation&rdquo;, the verse
              switches there and then. A click on a word puts its Hebrew or Greek on screen.
            </p>
          ),
        },
        {
          heading: "Never the wrong verse up.",
          body: (
            <>
              <p>
                Auto only projects references it&apos;s sure of. Anything less clear waits in the console for a click, or for Alt and a number. A reference that doesn&apos;t exist, such as 2 Peter chapter 4, is never projected: the operator sees a
                note that 2 Peter has three chapters.
              </p>
              <p>
                You can also search by hand: type &ldquo;jn 3 16&rdquo;, jump with a verse number, and step through a passage with the arrow keys. Long verses split cleanly across slides. Lyrics, slides and livestream outputs are in the same console:
                see{" "}
                <Link href="/church-presentation-software" className={SOLUTION_LINK}>
                  everything it does
                </Link>
                .
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          question: "What software do churches use to project Bible verses on screen?",
          answer: `Most use a presentation program where an operator looks up each reference. ${APP_NAME} works by hand too, but it also listens, so the verse is on screen as the preacher says it.`,
        },
        {
          question: "Can software project Bible verses automatically during a sermon?",
          answer: `Yes. ${APP_NAME} listens through a microphone or a sound desk feed and projects each verse as it's said, usually in under a second. Clear references go up by themselves; anything uncertain waits for the operator.`,
        },
        {
          question: "What if the preacher says the wrong reference?",
          answer: "A reference that doesn't exist is never projected; the operator sees a note instead. When the preacher corrects the reference, the corrected verse replaces the first.",
        },
        {
          question: "Does it work without internet?",
          answer: "Each Bible translation is kept on the computer after first use, so verses can still be found and shown if the connection drops. Listening reconnects by itself.",
        },
        {
          question: "Do you record the sermon?",
          answer: `No. ${APP_NAME} turns what it hears into text and keeps only the transcript, never the audio, and only after someone starts the service.`,
        },
      ]}
    />
  );
}
