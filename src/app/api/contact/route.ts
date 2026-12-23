import { NextResponse } from "next/server";
import { APP_NAME, LEGAL } from "@/lib/brand";

// The contact page's form: each message is emailed to the team (Resend), with
// the sender as the reply-to so answering is just Reply. Nothing is stored.

export const dynamic = "force-dynamic";

const FROM = process.env.CONTACT_FROM ?? `${APP_NAME} website <contact@reedark.com>`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A few messages an hour from one address is plenty; more is a script. Kept
// in memory, so it's per server instance: a speed bump, not a wall.
const WINDOW_MS = 60 * 60_000;
const PER_WINDOW = 5;
const recent = new Map<string, number[]>();

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // A hidden field people never see, and a form sent faster than anyone types:
  // a bot. Told it worked, so it doesn't try again.
  const startedAt = typeof body.startedAt === "number" ? body.startedAt : 0;
  if (text(body.website, 200) || Date.now() - startedAt < 3000) return NextResponse.json({ ok: true });

  const name = text(body.name, 120);
  const email = text(body.email, 200);
  const church = text(body.church, 160);
  const phone = text(body.phone, 40);
  const message = text(body.message, 5000);
  if (!name || !EMAIL.test(email) || message.length < 2) {
    return NextResponse.json({ error: "Add your name, a valid email and a message." }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (times.length >= PER_WINDOW) {
    return NextResponse.json({ error: `That's a lot of messages. Please email ${LEGAL.contactEmail} instead.` }, { status: 429 });
  }
  recent.set(ip, [...times, now]);

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("Contact form: RESEND_API_KEY is not set");
    return NextResponse.json({ error: `The form isn't working right now. Please email ${LEGAL.contactEmail}.` }, { status: 500 });
  }
  const rows: [string, string][] = [
    ["Name", name],
    ["Email", email],
    ["Church", church || "Not given"],
    ["Phone", phone || "Not given"],
  ];
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [LEGAL.contactEmail],
      reply_to: email,
      subject: `${body.demo === true ? "Demo request" : "Contact form"}: ${name}${church ? `, ${church}` : ""}`,
      text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${message}`,
      html: `<table>${rows.map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#666">${k}</td><td>${escape(v)}</td></tr>`).join("")}</table><p style="white-space:pre-wrap">${escape(message)}</p>`,
    }),
  });
  if (!res.ok) {
    console.error("Contact form: Resend", res.status, (await res.text()).slice(0, 300));
    return NextResponse.json({ error: `Your message couldn't be sent. Please try again, or email ${LEGAL.contactEmail}.` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
