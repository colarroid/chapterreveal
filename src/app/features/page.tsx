import {
  BookA,
  AudioLines,
  Blend,
  FileUp,
  Layers,
  BookOpen,
  Cast,
  CircleOff,
  ClipboardPaste,
  CornerDownRight,
  Download,
  Globe,
  History,
  Images,
  KeyRound,
  Languages,
  Link2,
  ListMusic,
  Mail,
  Mic,
  MonitorOff,
  MonitorPlay,
  MonitorUp,
  Music,
  Palette,
  PencilLine,
  Presentation,
  Quote,
  Search,
  SlidersHorizontal,
  Star,
  Timer,
  Type,
  Users,
  Video,
  WifiOff,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ConsoleDemo } from "@/components/landing/console-demo";
import { Reveal, Words } from "@/components/landing/reveal";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";
import { PLAN_LIMITS } from "@/lib/plans";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "Features: automatic scripture, lyrics and slides for churches",
  description: `Verses on screen as they're preached, translations switched on request, lyrics that follow the singing, PowerPoint imports, and projector, vMix and OBS outputs.`,
  path: "/features",
});

interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
  /** Only on the Paid plan. */
  paid?: boolean;
}

interface Group {
  id: string;
  icon: LucideIcon;
  /** On the jump links under the headline. */
  short: string;
  title: string;
  lead: string;
  features: Feature[];
}

const free = PLAN_LIMITS.free;
const paid = PLAN_LIMITS.paid;

const GROUPS: Group[] = [
  {
    id: "scripture",
    short: "Scripture",
    icon: BookOpen,
    title: "Scripture that follows the sermon",
    lead: "The preacher says it; it's on screen.",
    features: [
      {
        icon: Mic,
        title: "Hears every reference",
        body: "“John 3:16”, “John chapter three verse sixteen”, “Psalm one nineteen”, ranges and lists. Up on screen in under a second.",
      },
      { icon: CornerDownRight, title: "Follow-ups", body: "“Verse 17”, “go down to verse 20”, “chapter four verse two”: it remembers where the preacher is." },
      { icon: Quote, title: "Quoted verses", body: "Scripture read or quoted from memory, with no reference said, is recognised from its words." },
      { icon: Link2, title: "Pauses don't break it", body: "“Second Peter…” then “…chapter three verse seven” after a pause is joined back into one reference." },
      { icon: Zap, title: "Auto, or by hand", body: "Auto puts clear references straight up. Or every heard reference waits for a click, or Alt and a number." },
      { icon: CircleOff, title: "Says when a verse doesn't exist", body: "Misspoke “2 Peter 4”? The operator sees a note that 2 Peter has 3 chapters. Never projected." },
      { icon: AudioLines, title: "Voice commands", body: "“Next verse” and “previous verse” step through the passage as they're said." },
      { icon: Search, title: "Search and step", body: "Type “jn 3 16”, jump with a verse number, step with the arrow keys. Long verses split cleanly across slides." },
    ],
  },
  {
    id: "translations",
    short: "Translations",
    icon: Languages,
    title: "Bible translations",
    lead: "The one your church reads, switched in milliseconds.",
    features: [
      { icon: Languages, title: "Switch on request", body: "“Give me the NKJV” or “the New Living Translation”: it switches there and then." },
      { icon: BookOpen, title: "Popular translations", body: "KJV, NKJV, NLT, ASV, BSB, Young's Literal and more, with each publisher's credit line shown." },
      { icon: Star, title: "Favourites first", body: "Star the translations your church uses and they stay at the top of the list." },
      { icon: BookA, title: "Hebrew and Greek words", body: "Click a word in the verse to put its Hebrew or Greek on screen: the word as written, how it's said and what it means." },
      { icon: Download, title: "Works without internet", body: "Each translation is kept on the computer after first use, so a weak connection never stops the verses." },
    ],
  },
  {
    id: "worship",
    short: "Worship",
    icon: Music,
    title: "Lyrics that follow the singing",
    lead: "Praise and worship, without the slide guessing.",
    features: [
      { icon: AudioLines, title: "Follows the singing", body: "It listens and moves the lyrics line by line. Or let it only suggest, and you decide." },
      { icon: Music, title: "Song library", body: "A shared library of worship songs plus your church's own. Search by title or any line." },
      { icon: ListMusic, title: "Playlists", body: "Plan the set for Sunday; it listens for those songs first." },
      { icon: ClipboardPaste, title: "Paste any lyrics", body: "From Google or a lyrics site, split into clean slides with the extra text taken out." },
      { icon: PencilLine, title: "Change words live", body: "Choir sings it differently? Edit the slide for today; the library copy stays as it is." },
    ],
  },
  {
    id: "slides",
    short: "Slides",
    icon: Presentation,
    title: "Presentations",
    lead: "Announcements, pictures, videos and whole presentations in the same place.",
    features: [
      {
        icon: FileUp,
        title: "Import presentations",
        body: "Bring in a PowerPoint, a Google Slides deck or a PDF. Each page becomes a slide, ready to put up.",
        paid: true,
      },
      { icon: Type, title: "Text slides", body: "Announcements and notices, shown in your lyrics style." },
      { icon: Images, title: "Picture slides", body: `Up to ${free.slideImages} pictures side by side on one slide (${paid.slideImages} on Paid). On Free, pictures are kept 7 days.` },
      { icon: Blend, title: "Smooth fades", body: "Picture slides fade from one to the next, like PowerPoint's Fade transition." },
      {
        icon: Video,
        title: "Video slides",
        body: "Upload a video, or play one straight from this computer with nothing uploaded. Play, pause, restart, sound on or off, and choose what happens at the end.",
        paid: true,
      },
      { icon: Timer, title: "Countdowns and clocks", body: "Count down to the start of the service, or show the time, on the screen." },
      { icon: Layers, title: "Organised by service", body: "Keep each service's slides together in a presentation. Delete a single slide, an import or a whole presentation." },
      { icon: SlidersHorizontal, title: "Order and go live", body: "Drag slides into order. Double-click one to put it up, or play them round on a timer; the Live switch blanks the screen." },
    ],
  },
  {
    id: "screens",
    short: "Screens",
    icon: Cast,
    title: "Projector and livestream",
    lead: "One console, every screen in the building and online.",
    features: [
      { icon: MonitorUp, title: "Projector in one click", body: "Present opens the output full screen on the projector, with no address bar showing." },
      { icon: MonitorPlay, title: "Livestream outputs", body: "Scripture and lyrics, full screen or lower third on green, ready to key in vMix or OBS." },
      { icon: KeyRound, title: "Your own address", body: "Give your output a fixed, private address, so vMix and the projector never need setting up again." },
      { icon: MonitorOff, title: "Blank in one key", body: "L goes live, Esc blanks the screen. The preview shows exactly what the room sees." },
      { icon: Palette, title: "Design your screen", body: "Fonts, colours, size and position. Pictures, videos or moving gradients behind the words, separately for scripture and lyrics." },
      { icon: Images, title: "Background library", body: `Ready-made backgrounds to use straight away, plus your own: ${free.image} pictures and ${free.video} videos on Free, unlimited on Paid.` },
    ],
  },
  {
    id: "church",
    short: "Church and team",
    icon: Users,
    title: "Your church and team",
    lead: "Built for the people at the back.",
    features: [
      { icon: Users, title: "Media team", body: "Invite your team with single-use codes. Admins manage the church; operators run the service." },
      { icon: History, title: "Service history", body: "Every service's transcript, with each verse shown marked where it was said." },
      { icon: Mail, title: "Weekly summary", body: "Every Monday, your church gets an email of the week's services: a short summary of each sermon, the scriptures shown and the songs sung." },
      { icon: WifiOff, title: "Keeps going offline", body: "If the internet drops, search still works and the transcript is saved, then sent when it's back." },
      { icon: Mic, title: "Sound checks", body: "Pick the desk feed, watch the level, and get a warning if it goes silent or clips." },
      { icon: Timer, title: "Ends forgotten services", body: "If nobody presses End, the service stops itself after the silence you choose." },
      { icon: Globe, title: "Nothing to install", body: "Runs in Chrome or Edge on Windows, Mac or Chromebook. Log in from any computer, in light or dark." },
    ],
  },
];

export default async function FeaturesPage() {
  const signedIn = !!(await getSessionUser());
  const button = "type-button inline-flex h-[34px] items-center rounded-md px-3.5 transition-[opacity,background-color] duration-[var(--speed-md)]";
  return (
    <div className="min-h-dvh bg-bg">
      <JsonLd data={breadcrumbs({ name: "Features", path: "/features" })} />
      <SiteHeader signedIn={signedIn} light />

      {/* The page's hero, after parloa.com's "big hero": a label and a large
          serif headline across seven columns; the line and two buttons on
          the right; then the product in action below. */}
      <Reveal as="section" className="mx-auto grid max-w-[80rem] px-5 pt-36 pb-16 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:pt-[279px] lg:pb-[71px]">
        <div className="lg:col-span-7">
          <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
            Features
          </p>
          <h1 className="type-hero">
            <Words text="Everything it does, for every service." />
          </h1>
        </div>
        <div className="reveal-fade mt-10 lg:col-span-4 lg:col-start-9 lg:mt-[18px]" style={{ "--delay": "0.6s" } as CSSProperties}>
          <p className="type-body">
            Scripture, lyrics, slides and every screen, run from one console. Almost all of it is on the Free plan. Paid adds video slides and more room.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Link href={signedIn ? "/dashboard" : "/signup"} className={`${button} bg-ink text-bg hover:opacity-90`}>
              {signedIn ? "Open console" : "Set up your church"}
            </Link>
            <Link href="/pricing" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
              See pricing
            </Link>
          </div>
        </div>
      </Reveal>
      <Reveal className="mx-auto max-w-[80rem] px-5 sm:px-12">
        <div className="reveal-fade" style={{ "--delay": "0.3s" } as CSSProperties}>
          <ConsoleDemo />
        </div>
        {/* Jump to a group. */}
        <nav aria-label="Feature groups" className="reveal-cascade mt-10 flex flex-wrap gap-2" style={{ "--delay": "0.5s" } as CSSProperties}>
          {GROUPS.map(({ id, icon: Icon, short }) => (
            <a key={id} href={`#${id}`} className={`${button} gap-2 bg-surface text-ink hover:bg-surface-2`}>
              <Icon size={15} /> {short}
            </a>
          ))}
        </nav>
      </Reveal>

      <main className="mx-auto max-w-[80rem] space-y-28 px-5 pt-28 pb-28 sm:px-12 sm:space-y-32 sm:pt-32">
        {GROUPS.map(({ id, short, title, lead, features }) => (
          <Reveal as="section" key={id} id={id} className="scroll-mt-24">
            <p className="reveal-fade type-eyebrow pb-6 text-muted" style={{ "--delay": "0s" } as CSSProperties}>
              {short}
            </p>
            <div className="grid gap-6 lg:grid-cols-12 lg:gap-x-5">
              <h2 className="type-display-sm lg:col-span-7">
                <Words text={`${title}.`} />
              </h2>
              <p className="reveal-fade type-body text-muted lg:col-span-4 lg:col-start-9 lg:self-end">{lead}</p>
            </div>
            {/* One rounded panel of soft tiles with hairline gaps, as on the home page. */}
            <div className="reveal-fade mt-12 rounded-3xl bg-bg p-1.5 shadow-[0_4px_30px_rgba(18,18,17,0.06)] ring-1 ring-line" style={{ "--delay": "0.4s" } as CSSProperties}>
              <div className="grid gap-1 overflow-hidden rounded-2xl sm:grid-cols-2 lg:grid-cols-3">
                {features.map(({ icon: FIcon, title: ft, body, paid: isPaid }) => (
                  <div key={ft} className="flex flex-col gap-8 bg-surface p-6 transition-colors duration-200 hover:bg-surface-2">
                    <div className="flex items-center justify-between">
                      <FIcon size={19} className="text-ink" />
                      {isPaid && <span className="rounded-md bg-accent-fill px-2 py-1 type-micro text-on-accent uppercase">Paid</span>}
                    </div>
                    <div>
                      <h3 className="type-title">{ft}</h3>
                      <p className="mt-3 type-body text-muted">{body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        ))}

        <Reveal as="section" className="grid gap-6 border-t border-line pt-24 lg:grid-cols-12 lg:gap-x-5">
          <h2 className="type-display lg:col-span-7">
            <Words text="Ready for Sunday?" />
          </h2>
          <div className="reveal-fade lg:col-span-4 lg:col-start-9 lg:self-end" style={{ "--delay": "0.5s" } as CSSProperties}>
            <p className="type-body text-muted">Start free. You need a computer with Chrome or Edge, the sound desk feed, and a projector.</p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link href={signedIn ? "/dashboard" : "/signup"} className={`${button} bg-ink text-bg hover:opacity-90`}>
                {signedIn ? "Open console" : "Set up your church"}
              </Link>
              <Link href="/pricing" className={`${button} bg-surface text-ink hover:bg-surface-2`}>
                See pricing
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
