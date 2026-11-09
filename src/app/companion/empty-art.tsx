import { Bell, BookmarkSimple } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

// Empty states for the member app: a drawn picture of what will be here, on a
// faint grid, then a line of text. Drawn in code (no image files), in the
// app's own colours.

/** The faint grid behind a picture, fading out towards the edges. */
function Grid({ children, tall }: { children: ReactNode; tall?: boolean }) {
  return (
    <div className={`relative flex w-full items-center justify-center overflow-hidden ${tall ? "h-[22rem]" : "h-64"}`}>
      <div
        aria-hidden
        className="absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
        style={{
          backgroundImage: "linear-gradient(to right, rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.06) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          backgroundPosition: "center center",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Two grey bars, a line of text drawn, not written. */
function Lines({ tone = "grey" }: { tone?: "grey" | "accent" }) {
  const bar = tone === "accent" ? "bg-accent-fill/25" : "bg-black/[0.07]";
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-2">
      <span className={`h-2.5 w-3/5 rounded-full ${bar}`} />
      <span className={`h-2.5 w-full rounded-full ${bar}`} />
    </span>
  );
}

/** One notification, a card within a card, like the real ones. */
function Note({ fade, lit }: { fade: number; lit?: boolean }) {
  return (
    <div
      className={`relative w-56 rounded-2xl p-1.5 ${lit ? "bg-white shadow-[0_8px_28px_rgba(30,215,96,0.25)] ring-[1.5px] ring-accent-fill" : "bg-white ring-1 ring-black/15"}`}
      style={{ opacity: fade }}
    >
      <div className={`flex items-center gap-3 rounded-xl p-2.5 ring-1 ${lit ? "ring-accent-fill/40" : "ring-black/10"}`}>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${lit ? "bg-accent-fill/15 text-accent" : "bg-black/[0.04] text-black/30"}`}>
          <Bell size={18} />
        </span>
        <Lines tone={lit ? "accent" : "grey"} />
      </div>
      {lit && <span className="absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-full bg-accent-fill text-[11px] font-bold text-black">1</span>}
    </div>
  );
}

export function NotificationsArt() {
  return (
    <Grid tall>
      <div className="flex flex-col items-center">
        <Note fade={1} lit />
        {[0.85, 0.6, 0.35].map((fade) => (
          <div key={fade} className="flex flex-col items-center">
            <span aria-hidden className="h-3 w-px bg-black/10" />
            <Note fade={fade} />
          </div>
        ))}
      </div>
    </Grid>
  );
}

/** One saved sermon card: a picture, a title and two lines. */
function Card({ className, mark }: { className: string; mark?: boolean }) {
  // The front one, the sermon just saved, lit like the newest notification.
  const look = mark ? "ring-[1.5px] ring-accent-fill shadow-[0_8px_28px_rgba(30,215,96,0.25)]" : "ring-1 ring-black/10 shadow-[0_6px_24px_rgba(0,0,0,0.06)]";
  return (
    <div className={`absolute flex w-60 gap-3 rounded-2xl bg-white p-2.5 ${look} ${className}`}>
      <span className="h-16 w-16 shrink-0 rounded-xl bg-black/[0.05]" />
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-2">
        <span className="h-3 w-4/5 rounded-full bg-black/[0.08]" />
        <span className="h-2.5 w-full rounded-full bg-black/[0.05]" />
        <span className="h-2.5 w-2/3 rounded-full bg-black/[0.05]" />
      </span>
      {mark && (
        <span className="absolute -top-2.5 right-3 grid h-7 w-7 place-items-center rounded-lg bg-accent-fill text-black shadow-[0_4px_12px_rgba(30,215,96,0.35)]">
          <BookmarkSimple size={15} weight="fill" />
        </span>
      )}
    </div>
  );
}

export function SavedArt() {
  return (
    <Grid>
      <div className="relative h-44 w-72">
        <Card className="top-0 left-6 -rotate-3 opacity-70" />
        <Card className="top-9 left-14 rotate-[5deg] opacity-85" />
        <Card className="top-14 left-0 -rotate-[2deg]" mark />
      </div>
    </Grid>
  );
}

/** A bar of a line of text on the sermon page. */
const Bar = ({ w, dark }: { w: string; dark?: boolean }) => <span className={`block h-2 rounded-full ${dark ? "bg-black/[0.09]" : "bg-black/[0.06]"}`} style={{ width: w }} />;

/** A sermon's notes being written up: a page on a tilted sheet, read by a glowing line. */
export function SermonsArt() {
  return (
    <Grid>
      <div className="relative h-56 w-48">
        {/* The sheet underneath, tilted. */}
        <span aria-hidden className="absolute top-6 left-1 h-48 w-40 rotate-[8deg] rounded-2xl bg-black/[0.04] ring-1 ring-black/[0.06]" />
        {/* The page. */}
        <div className="absolute top-0 left-4 flex h-52 w-40 flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/10 shadow-[0_8px_28px_rgba(0,0,0,0.06)]">
          <div className="flex gap-3">
            <span className="h-11 w-11 shrink-0 rounded-lg bg-black/[0.06]" />
            <span className="flex flex-1 flex-col justify-center gap-2">
              <Bar w="70%" dark />
              <Bar w="100%" />
              <Bar w="85%" />
            </span>
          </div>
          <Bar w="100%" />
          <Bar w="88%" />
          <Bar w="94%" />
          <Bar w="80%" />
          <Bar w="70%" />
          {/* A signature at the foot. */}
          <svg aria-hidden viewBox="0 0 60 40" className="absolute right-3 bottom-3 h-9 w-12 text-black/55" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 30c6-2 10-12 14-22 2 8 3 18 2 26-1-6 4-14 10-20-6 10-10 16-8 20 4-4 10-10 18-12" />
          </svg>
        </div>
        {/* The line reading it, in the theme's green. */}
        <span aria-hidden className="absolute top-[46%] -left-1 h-2.5 w-52 rounded-full bg-accent-fill shadow-[0_6px_20px_rgba(30,215,96,0.55)]" />
        <span aria-hidden className="absolute top-[calc(46%+10px)] left-4 h-10 w-40 bg-gradient-to-b from-accent-fill/25 to-transparent" />
      </div>
    </Grid>
  );
}

/** A picture, then what this place is for. */
export function EmptyArt({ art, title, line }: { art: ReactNode; title: string; line: string }) {
  return (
    <div className="mt-2 flex flex-col items-center text-center">
      {art}
      <p className="-mt-2 text-[17px] font-bold">{title}</p>
      <p className="mt-1 max-w-xs text-[15px] leading-snug text-muted">{line}</p>
    </div>
  );
}
