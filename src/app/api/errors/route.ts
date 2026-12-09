import { NextResponse } from "next/server";
import { LOADED_BUILD } from "@/lib/release";
import { MAX_KINDS, MESSAGE_MAX, STACK_MAX, type ErrorKind } from "@/lib/ops/error-report";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../slides/member";

export const dynamic = "force-dynamic";

// Errors from a church's browser (lib/ops/error-report.ts), into
// client_errors (migration 0116) for the service check. Sent about once a
// minute while errors happen, and as the page goes.
//
//   { errors: [{ kind, message, stack, times, first_at, page, service_id }], console: {…}, build: "…" }

const KINDS = new Set<ErrorKind>(["error", "rejection", "render"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (v: unknown, max: number): string | null => (typeof v === "string" && v ? v.slice(0, max) : null);

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { errors?: unknown; console?: unknown; build?: unknown };
  if (!Array.isArray(body.errors)) return NextResponse.json({ error: "No errors" }, { status: 400 });
  const consoleInfo = body.console && typeof body.console === "object" && JSON.stringify(body.console).length <= 2000 ? body.console : null;
  const rows = body.errors.slice(0, MAX_KINDS).flatMap((e) => {
    const r = (e ?? {}) as Record<string, unknown>;
    const message = text(r.message, MESSAGE_MAX);
    if (!message || !KINDS.has(r.kind as ErrorKind)) return [];
    const first = typeof r.first_at === "string" && !Number.isNaN(Date.parse(r.first_at)) ? r.first_at : new Date().toISOString();
    return [
      {
        church_id: member.churchId,
        user_id: member.userId,
        service_id: typeof r.service_id === "string" && UUID.test(r.service_id) ? r.service_id : null,
        source: "web",
        build: text(body.build, 60) ?? LOADED_BUILD.slice(0, 60),
        page: text(r.page, 200),
        kind: r.kind as ErrorKind,
        message,
        stack: text(r.stack, STACK_MAX),
        times: Math.min(10_000, Math.max(1, Math.round(Number(r.times) || 1))),
        console: consoleInfo,
        first_at: first,
      },
    ];
  });
  if (!rows.length) return new NextResponse(null, { status: 204 });
  const supabase = await supabaseServer();
  // A service named must be this church's; otherwise the error is kept without it.
  const named = [...new Set(rows.map((r) => r.service_id).filter((id): id is string => !!id))];
  if (named.length) {
    const { data } = await supabase.from("services").select("id").eq("church_id", member.churchId).in("id", named);
    const ours = new Set((data ?? []).map((s) => s.id as string));
    for (const r of rows) if (r.service_id && !ours.has(r.service_id)) r.service_id = null;
  }
  const { error } = await supabase.from("client_errors").insert(rows);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
