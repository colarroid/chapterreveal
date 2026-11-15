import { NextResponse } from "next/server";
import { REQUIRED_UPDATE } from "@/lib/release";

// The build being served, and whether open consoles must take it
// (lib/release). Written once at build time and served as a static file
// from Vercel's network: the open windows that read it every few minutes
// run no server code.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json({ build: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev", required: REQUIRED_UPDATE });
}
