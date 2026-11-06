import { BrandLogo } from "@/components/brand-logo";

// What a church member sees, drawn for the website: the sermon list as a phone
// shows it. Made-up sermons, and hidden from screen readers and search: the page
// around it says the same in words.

const SAMPLES = [
  { date: "Sunday morning", title: "Walking by Faith", who: "Pastor Grace", line: "Faith grows when we act on what God has said, before we can see how it ends." },
  { date: "Last Sunday", title: "The Good Shepherd", who: "Pastor Daniel", line: "A shepherd knows his sheep by name, and goes after the one that wanders." },
  { date: "Two weeks ago", title: "Rooted in Grace", who: "Pastor Grace", line: "What keeps us standing is not our strength but where our roots are." },
];

export function MemberPhone({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`mx-auto w-full max-w-[320px] rounded-[2.6rem] bg-[#0b0b0b] p-2.5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] ring-1 ring-white/10 ${className}`}>
      <div className="overflow-hidden rounded-[2.1rem] bg-white text-[#121211]">
        <div className="bg-[#1ed760]/10 px-5 pt-7 pb-5">
          <BrandLogo mark className="h-5" />
          <p className="mt-4 text-[19px] leading-tight font-bold">Good morning, Sam!</p>
          <p className="mt-1 text-[12.5px] leading-snug">Here&apos;s what&apos;s been preached at your church.</p>
        </div>
        <div className="px-4 pt-4 pb-2">
          <p className="text-[15px] font-bold">Sermons</p>
          <ul className="mt-2.5 space-y-2">
            {SAMPLES.map((s) => (
              <li key={s.title} className="rounded-xl border border-black/15 p-3">
                <p className="text-[11px] text-black/55">{s.date}</p>
                <p className="mt-0.5 text-[14px] leading-snug font-bold">{s.title}</p>
                <p className="text-[11.5px]">{s.who}</p>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-black/55">{s.line}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-5 px-5 py-3.5">
          <span className="h-4 w-4 rounded-[5px] bg-black" />
          <span className="h-4 w-4 rounded-[5px] bg-black/20" />
          <span className="h-4 w-4 rounded-full bg-black/20" />
        </div>
      </div>
    </div>
  );
}
