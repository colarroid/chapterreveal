import { CalendarDays, Clock, CreditCard, QrCode, ScrollText, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { formatServiceTime, planEnded, planName, type Plan, type ServiceTime } from "@/lib/plans";
import { PageHead, Tile } from "./ui";

const longDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function Fact({ icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <div className="flex items-center gap-4 p-3">
      <Tile icon={icon} />
      <div className="min-w-0">
        <p className="truncate text-sm leading-4 font-semibold">{value}</p>
        <p className="mt-1 truncate text-sm leading-[18px] text-muted">{label}</p>
      </div>
    </div>
  );
}

function PlanCard({ plan, until, time }: { plan: Plan; until: string | null; time: Partial<ServiceTime> | null }) {
  const ended = plan === "paid" && planEnded(until);
  const left = typeof time?.limit === "number" && typeof time.used === "number" ? time.limit - time.used : null;
  return (
    <section aria-label="Your plan" className="card mt-12 overflow-hidden">
      <div className="flex items-start gap-3 px-6 pt-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-6 font-semibold tracking-[-0.02em]">Your plan</h2>
          <p className="text-sm leading-6 text-muted">What your church is on, and how long for.</p>
        </div>
        <Chip tone={ended ? "warn" : "ok"}>{ended ? "Ended" : "Active"}</Chip>
      </div>
      <div className="grid px-3 pt-3 pb-3 sm:grid-cols-2">
        <Fact icon={CreditCard} value={planName(plan)} label="Plan" />
        {plan === "paid" ? (
          <Fact icon={CalendarDays} value={until ? longDate(until) : "No expiry date"} label={ended ? "Ended on" : "Expires on"} />
        ) : (
          <Fact icon={Clock} value={left === null ? "Not available" : formatServiceTime(left)} label="Service time left" />
        )}
      </div>
      {(plan !== "paid" || ended) && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-surface px-6 py-5">
          <div className="min-w-0">
            <p className="text-sm leading-5 font-semibold">{ended ? "Your Pro plan has ended" : "Every Sunday, no limit"}</p>
            <p className="text-sm leading-5 text-muted">{ended ? "See pricing to renew it." : "Pro makes service time unlimited."}</p>
          </div>
          <a href="/pricing?billing=yearly" className="inline-flex h-10 items-center rounded-md border border-line bg-bg px-5 text-sm font-semibold tracking-[-0.02em] transition-colors hover:bg-surface-2">
            See pricing
          </a>
        </div>
      )}
    </section>
  );
}

function Stat({ href, icon: Icon, value, label, note }: { href: string; icon: LucideIcon; value: number; label: string; note: string }) {
  return (
    <Link href={href} className="block rounded-lg bg-surface p-6 transition-colors hover:bg-surface-2">
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full border border-line bg-bg">
        <Icon size={18} strokeWidth={1.75} />
      </span>
      <p className="mt-5 text-[32px] leading-10 font-semibold tracking-[-0.04em] tabular-nums">{value.toLocaleString()}</p>
      <p className="mt-1 text-base leading-6 font-semibold tracking-[-0.02em]">{label}</p>
      <p className="mt-1 text-sm leading-[18px] text-muted">{note}</p>
    </Link>
  );
}

export function Overview({
  churchName,
  plan,
  until,
  time,
  waiting,
  published,
  members,
}: {
  churchName: string;
  plan: Plan;
  until: string | null;
  time: Partial<ServiceTime> | null;
  waiting: number;
  published: number;
  members: number;
}) {
  const title = /[.!?]$/.test(churchName.trim()) ? churchName.trim() : `${churchName.trim()}.`;
  return (
    <main className="portal-main">
      <PageHead title={title} then={waiting ? `${waiting.toLocaleString()} ${waiting === 1 ? "sermon" : "sermons"} to approve.` : "All caught up."} lead="Check each sermon, and your members can read it on their phones all week.">
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/sermons" className="inline-flex h-10 items-center rounded-md bg-surface-2 px-6 text-sm font-semibold tracking-[-0.02em] transition-colors hover:bg-surface-3">
            Review sermons
          </Link>
          <Link href="/qr-code" className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-5 text-sm font-semibold tracking-[-0.02em] transition-colors hover:bg-surface">
            <QrCode size={15} aria-hidden /> QR code
          </Link>
        </div>
      </PageHead>

      <h2 className="mt-12 text-base leading-6 font-semibold tracking-[-0.02em] lg:mt-16">At a glance</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Stat href="/sermons" icon={ScrollText} value={waiting} label="Waiting" note="Sermons to check and publish" />
        <Stat href="/sermons" icon={ShieldCheck} value={published} label="Published" note="Sermons your members can read" />
        <Stat href="/members" icon={Users} value={members} label="Members" note="People who joined your church" />
      </div>

      <PlanCard plan={plan} until={until} time={time} />
    </main>
  );
}
