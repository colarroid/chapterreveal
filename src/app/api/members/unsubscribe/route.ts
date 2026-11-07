import { createClient } from "@supabase/supabase-js";
import { stopTokenIsRight } from "@/lib/summary/member-email";

export const dynamic = "force-dynamic";

// The link in a sermon email. Opening it only asks, since mail apps open links
// by themselves to check them; pressing the button (or a mail app's own
// unsubscribe, which posts here) is what turns the emails off.

function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · ReedArk</title></head>
<body style="margin:0;background:#f5f5f5;color:#121212;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<main style="box-sizing:border-box;max-width:440px;margin:15vh auto 0;padding:32px 24px;background:#fff;border-radius:12px;text-align:center">
<h1 style="margin:0 0 8px;font-size:20px">${title}</h1>${body}</main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

const line = (text: string) => `<p style="margin:0;font-size:15px;line-height:22px;color:#5e5e5e">${text}</p>`;

const WRONG = () => page("That link isn't right", line("Open Settings in the app to change your emails."), 400);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const u = searchParams.get("u") ?? "";
  const t = searchParams.get("t") ?? "";
  if (!stopTokenIsRight(u, t)) return WRONG();
  // Only the checked values go back into the page.
  return page(
    "Stop sermon emails?",
    `${line("You won't be emailed when your church approves a new sermon. You can still read every sermon in the app.")}
<form method="post" action="/api/members/unsubscribe?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}" style="margin-top:20px"><button type="submit" style="height:44px;padding:0 24px;border:0;border-radius:999px;background:#121212;color:#fff;font-size:15px;font-weight:600;cursor:pointer">Stop these emails</button></form>`,
  );
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const u = searchParams.get("u") ?? "";
  if (!stopTokenIsRight(u, searchParams.get("t") ?? "")) return WRONG();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return page("Something went wrong", line("Please try again in a moment."), 500);
  const { error } = await createClient(url, serviceKey, { auth: { persistSession: false } }).from("church_followers").update({ email_updates: false }).eq("user_id", u);
  if (error) return page("Something went wrong", line("Please try again in a moment."), 500);
  return page("Done", line("You won't get these emails any more. You can turn them back on in Settings in the app."));
}
