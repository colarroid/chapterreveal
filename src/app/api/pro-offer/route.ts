import { NextResponse } from "next/server";
import { LEGAL } from "@/lib/brand";
import { COUNTRIES } from "@/lib/geo";
import { claimChat, readClaim } from "@/lib/pro-offer";
import { sendEmail } from "@/lib/summary/send";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// A church admin claimed three months of Pro (migration 0132). The claim is
// recorded as them, which also saves their details and the church's, then the
// team is emailed, with a link that opens a WhatsApp chat with them. A failed
// email doesn't undo the claim.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const c = readClaim(await req.json().catch(() => null));

  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("claim_pro_offer", {
    p_first: c.firstName,
    p_last: c.lastName,
    p_phone: c.phone,
    p_church_name: c.churchName,
    p_country: c.country,
    p_region: c.region,
    p_street: c.street,
  });
  if (error) {
    // Ours (P0001) are written for people; anything else isn't.
    if (error.code !== "P0001") console.error("Pro offer claim:", error);
    return NextResponse.json({ error: error.code === "P0001" ? error.message : "That couldn't be saved. Please try again." }, { status: 400 });
  }

  const country = COUNTRIES.find((x) => x.code === c.country)?.name ?? c.country;
  const rows: [string, string][] = [
    ["Name", `${c.firstName} ${c.lastName}`],
    ["Church", c.churchName],
    ["Address", [c.street, c.region, country].filter(Boolean).join(", ")],
    ["WhatsApp", c.phone],
    ["Email", user.email],
  ];
  const chat = claimChat(c);
  try {
    await sendEmail([LEGAL.contactEmail], {
      subject: `3 months free: ${c.churchName}`,
      text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nMessage them on WhatsApp:\n${chat}\n\nTo turn it on: admin site, Churches, ${c.churchName}, Pro, ending in 3 months.`,
      html: `<table>${rows.map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#666">${k}</td><td>${esc(v)}</td></tr>`).join("")}</table><p><a href="${esc(chat)}">Message them on WhatsApp</a></p><p style="color:#666">To turn it on: admin site, Churches, ${esc(c.churchName)}, Pro, ending in 3 months.</p>`,
    });
  } catch (e) {
    console.error("Pro offer email:", e);
  }
  return NextResponse.json({ ok: true, phone: c.phone });
}
