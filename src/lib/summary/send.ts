import "server-only";
import { APP_NAME, LEGAL } from "@/lib/brand";

/** Where these emails come from. reedark.com is verified in Resend. */
const FROM = process.env.SUMMARY_FROM ?? `${APP_NAME} <summary@reedark.com>`;

export async function sendEmail(to: string[], email: { subject: string; html: string; text: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, reply_to: LEGAL.supportEmail, to, subject: email.subject, html: email.html, text: email.text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Up to 100 at once, each to one person, with its own way to stop them. */
export async function sendEmails(emails: { to: string; subject: string; html: string; text: string; stopUrl: string }[]): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(
      emails.map((e) => ({
        from: FROM,
        reply_to: LEGAL.supportEmail,
        to: [e.to],
        subject: e.subject,
        html: e.html,
        text: e.text,
        headers: { "List-Unsubscribe": `<${e.stopUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      })),
    ),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

