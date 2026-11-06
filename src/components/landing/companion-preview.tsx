"use client";

import { ArrowRight, ArrowUp, BookOpen, Check, ChevronDown, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./use-playback";

// The Companion as it might one day feel: a chat either side of the orb. It
// starts by itself once it's on screen, and visitors can answer for themselves,
// by tapping a suggestion or typing. It's all scripted in this page: nothing
// typed here is sent anywhere, and no AI is involved. The sermons and preachers
// are examples, and the verses are the King James Version.

interface Verse {
  ref: string;
  text: string;
}

interface Sermon {
  title: string;
  by: string;
  when: string;
  why: string;
  verses: Verse[];
}

interface Scene {
  id: string;
  chip: string;
  said: string;
  ack: string;
  sermons: Sermon[];
}

const SCENES: Scene[] = [
  {
    id: "waiting",
    chip: "Tired of waiting",
    said: "It's been a hard season. I've been waiting on God for so long, and I'm tired.",
    ack: "That sounds heavy to carry. Let me look through what your pastor has taught about seasons like this.",
    sermons: [
      {
        title: "Strength for the Waiting Season",
        by: "Pastor David Okoro",
        when: "Sunday Service, 1 Nov",
        why: "Waiting on God is not wasted time. He renews our strength while we wait.",
        verses: [
          { ref: "Isaiah 40:31", text: "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint." },
          { ref: "Galatians 6:9", text: "And let us not be weary in well doing: for in due season we shall reap, if we faint not." },
        ],
      },
      {
        title: "God Is Working in It All",
        by: "Rev. Emeka Nwosu",
        when: "Faith Conference, 3 Oct",
        why: "Nothing in your story is wasted, including the seasons you don't understand.",
        verses: [{ ref: "Romans 8:28", text: "And we know that all things work together for good to them that love God, to them who are the called according to his purpose." }],
      },
    ],
  },
  {
    id: "anxious",
    chip: "Anxious and worried",
    said: "Everything feels uncertain right now, and I can't stop worrying.",
    ack: "I hear you. Let me find where your pastor has spoken to worry.",
    sermons: [
      {
        title: "Prayer Instead of Panic",
        by: "Pastor Ruth Danjuma",
        when: "Midweek Service, 28 Oct",
        why: "Worry tells us to carry everything ourselves. Prayer hands the weight to God.",
        verses: [
          { ref: "Philippians 4:6-7", text: "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus." },
          { ref: "Proverbs 3:5-6", text: "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths." },
        ],
      },
    ],
  },
  {
    id: "decision",
    chip: "Facing a big decision",
    said: "I have a big decision ahead of me, and I'm scared to take the next step.",
    ack: "That takes courage to say. Let me see what your pastor has shared about stepping forward.",
    sermons: [
      {
        title: "Courage for the Next Step",
        by: "Pastor Ruth Danjuma",
        when: "Second Service, 11 Oct",
        why: "Courage comes from knowing who is with you, not from knowing everything ahead.",
        verses: [
          { ref: "Joshua 1:9", text: "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest." },
          { ref: "Hebrews 11:1", text: "Now faith is the substance of things hoped for, the evidence of things not seen." },
        ],
      },
    ],
  },
  {
    id: "grateful",
    chip: "Feeling grateful",
    said: "Honestly, it's been a good week. I just want to say thank you.",
    ack: "I love that. Here's something from your pastor to keep that going.",
    sermons: [
      {
        title: "A Heart of Thanksgiving",
        by: "Pastor David Okoro",
        when: "First Service, 25 Oct",
        why: "God's mercies are new every morning, so each day gives a fresh reason to be thankful.",
        verses: [
          { ref: "1 Thessalonians 5:18", text: "In every thing give thanks: for this is the will of God in Christ Jesus concerning you." },
          { ref: "Lamentations 3:22-23", text: "It is of the LORD'S mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness." },
        ],
      },
    ],
  },
];

/** Someone typing this needs a person now, not a sermon, even in a preview. */
const IN_DANGER = /suicid|kill myself|end my life|take my life|hurt myself|harm myself|self.?harm|want to die/i;
const SAFE_REPLY = "I'm really glad you said something. This is only a preview, so please reach out to someone now: your pastor, someone you trust, or your local emergency number. You matter, and you don't have to face this alone.";

/** A typed message finds the nearest scene. It's a preview: this is all there is behind it. */
function sceneFor(text: string): Scene {
  const t = text.toLowerCase();
  if (/worr|anxi|afraid|fear|uncertain|stress|panic|overwhelm/.test(t)) return SCENES[1];
  if (/decision|decide|next step|scared|choose|move|career|courage/.test(t)) return SCENES[2];
  if (/thank|grateful|good week|happy|bless|joy|praise/.test(t)) return SCENES[3];
  return SCENES[0];
}

type Message = { id: number; from: "companion"; text: string } | { id: number; from: "member"; text: string; read: boolean } | { id: number; from: "companion"; sermon: Sermon };

function Avatar() {
  return <span aria-hidden className="mb-0.5 h-7 w-7 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffffff_0%,#39d5f2_30%,#1f4fe0_62%,#06103f_100%)] shadow-[0_2px_8px_rgba(31,79,224,0.35)]" />;
}

function Dots() {
  return (
    <span className="flex h-5 items-center gap-1" aria-label="Typing">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-current opacity-50" style={{ animationDelay: `${i * 180}ms` }} />
      ))}
    </span>
  );
}

const RISE = "animate-[rise-in_0.35s_var(--ease-soft)_both] motion-reduce:animate-none";
// Each side stays clear of the orb on a wide screen.
const SIDE = "max-w-[85%] lg:max-w-[min(calc(50%-13.5rem),27rem)]";
const COMPANION_BUBBLE = "rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-[15px] leading-snug text-[#121212] shadow-[0_4px_18px_rgba(20,40,120,0.08)]";

function FromCompanion({ children, avatar = true }: { children: React.ReactNode; avatar?: boolean }) {
  return (
    <div className={`${RISE} ${SIDE} flex shrink-0 items-end gap-2 self-start`}>
      {avatar ? <Avatar /> : <span className="w-7 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function SermonCard({ sermon }: { sermon: Sermon }) {
  const [open, setOpen] = useState<string | null>(null);
  const verse = sermon.verses.find((v) => v.ref === open);
  return (
    <article className={`${COMPANION_BUBBLE} !p-3.5`}>
      <p className="text-xs text-[#5e6066]">{sermon.when}</p>
      <h3 className="mt-1 flex items-start gap-1.5 text-[15px] leading-snug font-bold">
        <span className="min-w-0 flex-1">{sermon.title}</span>
        <ArrowRight size={15} className="mt-0.5 shrink-0 text-[#1f4fe0]" aria-hidden />
      </h3>
      <p className="text-[13px] text-[#121212]/80">{sermon.by}</p>
      <p className="mt-1.5 text-[13px] leading-snug text-[#5e6066]">{sermon.why}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {sermon.verses.map((v) => (
          <button
            key={v.ref}
            type="button"
            aria-expanded={open === v.ref}
            onClick={() => setOpen(open === v.ref ? null : v.ref)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${open === v.ref ? "bg-[#1f4fe0] text-white" : "bg-[#eef1fb] text-[#1f4fe0] hover:bg-[#dfe6fb]"}`}
          >
            <BookOpen size={12} aria-hidden /> {v.ref}
            <ChevronDown size={12} aria-hidden className={`transition-transform ${open === v.ref ? "rotate-180" : ""}`} />
          </button>
        ))}
      </div>
      {verse && <p className={`${RISE} mt-2.5 border-l-2 border-[#1f4fe0] pl-3 font-serif text-[14px] leading-relaxed`}>{verse.text}</p>}
    </article>
  );
}

export function CompanionPreview() {
  const reduced = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [looking, setLooking] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(true);
  const [spoken, setSpoken] = useState(false);
  // Anything the visitor does takes over from the conversation playing by itself.
  const taken = useRef(false);
  const nextId = useRef(1);
  const reducedRef = useRef(reduced);
  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        setOnScreen(e.isIntersecting);
        if (e.isIntersecting) setSeen(true);
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The orb plays only on screen, and quickens as the Companion looks.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (onScreen && !reduced) void v.play().catch(() => {});
    else v.pause();
  }, [onScreen, reduced]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = looking ? 2 : 1;
  }, [looking]);

  // Newest at the bottom, as in any chat, unless they've scrolled up to read.
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 260) el.scrollTo({ top: el.scrollHeight, behavior: reducedRef.current ? "auto" : "smooth" });
  }, [messages, typing, looking]);

  const pause = useCallback((ms: number) => new Promise<void>((r) => setTimeout(r, reducedRef.current ? 0 : ms)), []);

  /** The Companion types for a moment, then its words come through a few at a time. */
  const companionSays = useCallback(
    async (text: string, think = 900) => {
      setTyping(true);
      await pause(think);
      setTyping(false);
      const id = nextId.current++;
      if (reducedRef.current) {
        setMessages((m) => [...m, { id, from: "companion", text }]);
        return;
      }
      const words = text.split(" ");
      setMessages((m) => [...m, { id, from: "companion", text: words[0] }]);
      for (let i = 2; i <= words.length; i++) {
        await pause(38);
        const shown = words.slice(0, i).join(" ");
        setMessages((m) => m.map((x) => (x.id === id ? { ...x, text: shown } : x)));
      }
    },
    [pause],
  );

  const memberSends = useCallback(
    async (text: string) => {
      const id = nextId.current++;
      setDraft("");
      setSpoken(true);
      setMessages((m) => [...m, { id, from: "member", text, read: false }]);
      await pause(650);
      setMessages((m) => m.map((x) => (x.id === id && x.from === "member" ? { ...x, read: true } : x)));
    },
    [pause],
  );

  /** Fills the box a letter at a time, for the conversation playing by itself. */
  const typeIn = useCallback(
    async (text: string) => {
      if (reducedRef.current) return;
      for (let i = 1; i <= text.length; i++) {
        if (taken.current) return;
        setDraft(text.slice(0, i));
        await pause(22);
      }
      await pause(350);
    },
    [pause],
  );

  const reply = useCallback(
    async (text: string, scene: Scene) => {
      if (IN_DANGER.test(text)) {
        await companionSays(SAFE_REPLY, 1000);
        return;
      }
      await companionSays(scene.ack);
      setLooking("Reading your pastor's sermons…");
      await pause(1500);
      setLooking(scene.sermons.length > 1 ? `Found ${scene.sermons.length} sermons from your church` : "Found a sermon from your church");
      await pause(800);
      setLooking(null);
      await companionSays(scene.sermons.length > 1 ? "These could help:" : "This one could help:", 500);
      for (const sermon of scene.sermons) {
        setTyping(true);
        await pause(700);
        setTyping(false);
        const id = nextId.current++;
        setMessages((m) => [...m, { id, from: "companion", sermon }]);
        await pause(300);
      }
    },
    [companionSays, pause],
  );

  // The visitor sends something: by tapping a suggestion, or typing it.
  async function send(text: string) {
    const said = text.trim();
    if (!said || busy) return;
    taken.current = true;
    setBusy(true);
    await memberSends(said);
    await reply(said, sceneFor(said));
    if (!IN_DANGER.test(said)) await companionSays("You don't have to carry this alone. Your pastor and church are here for you too.", 900);
    setBusy(false);
  }

  // Once on screen: the question, then an answer plays out if nobody steps in.
  useEffect(() => {
    if (!seen) return;
    let stopped = false;
    void (async () => {
      await pause(400);
      if (stopped) return;
      await companionSays("Hi, it's good to see you.", 700);
      await companionSays("How are you feeling today?", 700);
      if (stopped) return;
      setBusy(false);
      if (reducedRef.current) return;
      await pause(3500);
      if (stopped || taken.current) return;
      const scene = SCENES[0];
      await typeIn(scene.said);
      if (stopped || taken.current) return;
      setBusy(true);
      await memberSends(scene.said);
      await reply(scene.said, scene);
      await pause(1500);
      await typeIn("Thank you. I needed this.");
      if (taken.current) {
        setBusy(false);
        return;
      }
      await memberSends("Thank you. I needed this.");
      await companionSays("You don't have to carry this alone. Your pastor and church are here for you too.");
      setBusy(false);
    })();
    return () => {
      stopped = true;
    };
  }, [seen, pause, companionSays, memberSends, typeIn, reply]);

  const lastMember = [...messages].reverse().find((m) => m.from === "member");

  return (
    <section ref={root} aria-label="A preview of the ReedArk Companion" className="relative overflow-hidden bg-[#e6e8ea] text-[#121212]">
      <div className="mx-auto max-w-[88rem] px-5 pt-24 pb-20 sm:px-12 sm:pt-32 sm:pb-28">
        <div className="mx-auto max-w-[44rem] text-center">
          <h2 className="type-display">A companion for the season you&apos;re in.</h2>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold ring-1 ring-black/5">
            <Sparkles size={13} className="text-[#1f4fe0]" aria-hidden /> Coming soon
          </p>
          <p className="mt-5 type-body text-[#121212]/70">Every approved sermon adds to a library of what your own pastor has taught. It will point to that teaching and to scripture, and back to your pastor and church.</p>
        </div>

        <div className="relative mt-8 sm:mt-12">
          {/* The orb: in the middle on a wide screen, with the chat either side of it. */}
          <div className="pointer-events-none relative mx-auto w-[min(100%,15rem)] lg:absolute lg:top-1/2 lg:left-1/2 lg:w-[26rem] lg:-translate-x-1/2 lg:-translate-y-1/2">
            <video
              ref={video}
              src="/landing/companion-orb.mp4"
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden
              tabIndex={-1}
              // Edges faded, so no line shows where the video meets the page.
              className={`aspect-[4/3] w-full object-cover transition-transform duration-700 [mask-image:radial-gradient(closest-side,black_82%,transparent)] ${looking ? "scale-125 lg:scale-[1.35]" : "scale-110 lg:scale-125"}`}
            />
            {looking && <p className={`${RISE} absolute inset-x-0 -bottom-1 text-center text-xs font-semibold text-[#1f4fe0] lg:bottom-0`}>{looking}</p>}
          </div>

          <div
            ref={scroller}
            aria-live="polite"
            className="relative flex h-[26rem] flex-col gap-1.5 overflow-y-auto overscroll-contain py-4 [mask-image:linear-gradient(to_bottom,transparent,black_1.5rem,black)] [scrollbar-width:none] lg:h-[34rem]"
          >
            {/* Keeps a short conversation at the foot, next to the box. */}
            <div className="mt-auto" aria-hidden />
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const after = messages[i + 1];
              if (m.from === "member") {
                return (
                  <div key={m.id} className={`${RISE} ${SIDE} ${before && before.from !== "member" ? "mt-2" : ""} shrink-0 self-end text-right`}>
                    <p className="inline-block rounded-2xl rounded-br-md bg-[#121212] px-4 py-2.5 text-left text-[15px] leading-snug text-white">{m.text}</p>
                    {m === lastMember && m.read && (
                      <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-[#121212]/50">
                        <Check size={11} aria-hidden /> Read
                      </p>
                    )}
                  </div>
                );
              }
              // The avatar sits by the last of a run of messages, as chat apps do.
              const lastOfRun = !after || after.from === "member";
              return (
                <div key={m.id} className={`contents ${before?.from === "member" ? "[&>div]:mt-2" : ""}`}>
                  <FromCompanion avatar={lastOfRun && !typing}>{"sermon" in m ? <SermonCard sermon={m.sermon} /> : <p className={`${COMPANION_BUBBLE} inline-block`}>{m.text}</p>}</FromCompanion>
                </div>
              );
            })}
            {typing && (
              <FromCompanion>
                <p className={`${COMPANION_BUBBLE} inline-block text-[#121212]`}>
                  <Dots />
                </p>
              </FromCompanion>
            )}
          </div>
        </div>

        {/* Answer for yourself. */}
        <div className="relative mx-auto mt-4 max-w-[38rem]">
          <div className="flex flex-wrap justify-center gap-1.5">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={busy}
                onClick={() => void send(s.said)}
                className="rounded-full bg-white/70 px-3 py-1.5 text-[13px] font-semibold ring-1 ring-black/5 transition hover:bg-white hover:ring-[#1f4fe0] disabled:opacity-40 disabled:hover:bg-white/70 disabled:hover:ring-black/5"
              >
                {s.chip}
              </button>
            ))}
          </div>
          <form
            className="mt-3 flex items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-5 shadow-[0_6px_24px_rgba(20,40,120,0.1)] ring-1 ring-black/5 transition focus-within:ring-[#1f4fe0]"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <input
              value={draft}
              maxLength={200}
              aria-label="Tell the Companion how you're feeling"
              placeholder={spoken ? "Say something else…" : "Tell me how you're feeling…"}
              onFocus={() => {
                if (!taken.current && !spoken) setDraft("");
                taken.current = true;
              }}
              onChange={(e) => {
                taken.current = true;
                setDraft(e.target.value);
              }}
              className="h-9 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#121212]/40 sm:text-[15px]"
            />
            <button type="submit" aria-label="Send" disabled={busy || !draft.trim()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#121212] text-white transition disabled:opacity-25">
              <ArrowUp size={17} aria-hidden />
            </button>
          </form>
          <p className="mt-3 text-center text-xs text-[#121212]/55">This is a preview. Nothing you type is sent anywhere.</p>
        </div>
      </div>
    </section>
  );
}
