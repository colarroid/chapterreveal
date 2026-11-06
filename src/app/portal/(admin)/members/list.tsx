"use client";

import { Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { GENDER_LABEL, type Gender } from "@/components/gender-picker";

export interface Member {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  gender: Gender | null;
  joined_at: string;
}

type Filter = "all" | "male" | "female";

export function MemberList({ members }: { members: Member[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const counts = useMemo(
    () => ({ all: members.length, male: members.filter((m) => m.gender === "male").length, female: members.filter((m) => m.gender === "female").length }),
    [members],
  );
  const q = query.trim().toLowerCase();
  const shown = members.filter((m) => (filter === "all" || m.gender === filter) && (!q || `${m.first_name} ${m.last_name} ${m.email}`.toLowerCase().includes(q)));

  if (!members.length) {
    return (
      <div className="mt-6 flex flex-col items-center card px-6 py-14 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
          <Users size={24} />
        </span>
        <p className="mt-4 font-bold">No members yet</p>
        <p className="mt-0.5 text-sm leading-snug text-muted">People appear here when they scan your QR code and sign up.</p>
      </div>
    );
  }

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "male", "female"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`h-9 rounded-md px-3 text-sm transition-colors ${filter === f ? "bg-ink font-semibold text-bg" : "bg-surface-2 text-muted hover:text-ink"}`}
          >
            {f === "all" ? "All" : GENDER_LABEL[f]} <span className="tabular-nums">{counts[f]}</span>
          </button>
        ))}
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Search members</span>
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" className="inset-field h-9 w-full rounded-md bg-bg pr-3 pl-9 text-sm" />
        </label>
      </div>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Name</th>
              <th scope="col" className="px-4 py-3 font-semibold">Email</th>
              <th scope="col" className="px-4 py-3 font-semibold">Gender</th>
              <th scope="col" className="px-4 py-3 font-semibold">Joined</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.user_id} className="border-t border-line">
                <td className="px-4 py-3 font-semibold">{[m.first_name, m.last_name].filter(Boolean).join(" ") || "No name"}</td>
                <td className="px-4 py-3 text-muted">{m.email}</td>
                <td className="px-4 py-3 text-muted">{m.gender ? GENDER_LABEL[m.gender] : "Not given yet"}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">{new Date(m.joined_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="border-t border-line px-4 py-8 text-center text-sm text-muted">No members match.</p>}
      </div>
    </section>
  );
}
