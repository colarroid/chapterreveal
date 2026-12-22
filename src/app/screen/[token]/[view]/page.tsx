import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CHROMA_GREEN } from "@/lib/display/theme";
import { OutputScreen } from "../output";

export const metadata: Metadata = { title: "Output", robots: { index: false, follow: false } };

// Separate outputs for vMix and OBS: /screen/<address>/scripture and
// /screen/<address>/lyrics fill the screen with the Design look;
// .../lower puts them in a band at the bottom on chroma green.
// /screen/<address>/announcements is the announcement alone, crossing the
// bottom on chroma green, whatever else is on the screens (?at=top: the top).
// /screen/<address>/points is the sermon points alone, whatever the main
// screen has up; .../lower is the point as a subtitle.
const ONLY = { scripture: "scripture", lyrics: "song" } as const;

export default async function SingleOutput({ params, searchParams }: { params: Promise<{ token: string; view: string }>; searchParams: Promise<{ present?: string; at?: string }> }) {
  const { token, view } = await params;
  const { present, at } = await searchParams;
  if (view === "announcements") return <OutputScreen token={token} layout="lower" tickerOnly tickerEdge={at === "top" ? "top" : "bottom"} chroma={CHROMA_GREEN} present={present === "1"} />;
  if (view === "points") return <OutputScreen token={token} layout="full" pointsOnly present={present === "1"} />;
  const only = ONLY[view as keyof typeof ONLY];
  if (!only) notFound();
  return <OutputScreen token={token} layout="full" only={only} present={present === "1"} />;
}
