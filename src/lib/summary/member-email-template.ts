// The email a member gets when their church approves a sermon. No scripture
// text: that stays with signed-in members, in the app.

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const OVERVIEW_CHARS = 280;

export function shortOverview(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= OVERVIEW_CHARS) return clean;
  const cut = clean.slice(0, OVERVIEW_CHARS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1))}…`;
}

export function memberSermonEmail(s: {
  churchName: string;
  firstName: string;
  title: string;
  preacher: string | null;
  overview: string;
  preachedAt: string;
  readUrl: string;
  stopUrl: string;
}) {
  const date = new Date(s.preachedAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const byline = [s.preacher, date].filter(Boolean).join(" · ");
  const overview = shortOverview(s.overview);
  const hello = s.firstName.trim() ? `Hi ${s.firstName.trim()},` : "Hello,";
  const intro = `${s.churchName} has shared a new sermon.`;
  const footer = `You're getting this because you joined ${s.churchName} on ReedArk.`;
  return {
    subject: `New sermon from ${s.churchName}: ${s.title}`,
    text: `${hello}\n\n${intro}\n\n${s.title}\n${byline}\n\n${overview}\n\nRead the sermon: ${s.readUrl}\n\n${footer}\nStop these emails: ${s.stopUrl}`,
    html: `<!doctype html><html><body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#121212">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px"><tr><td style="padding:28px 24px">
<p style="margin:0 0 16px;font-size:15px;line-height:22px">${escape(hello)}</p>
<p style="margin:0 0 24px;font-size:15px;line-height:22px;color:#5e5e5e">${escape(intro)}</p>
<h1 style="margin:0;font-size:22px;line-height:28px;font-weight:700">${escape(s.title)}</h1>
<p style="margin:6px 0 16px;font-size:14px;line-height:20px;color:#5e5e5e">${escape(byline)}</p>
<p style="margin:0 0 24px;font-size:15px;line-height:23px">${escape(overview)}</p>
<a href="${escape(s.readUrl)}" style="display:inline-block;background:#1ed760;color:#000000;font-size:15px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px">Read the sermon</a>
</td></tr></table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:18px;color:#8b8b8b">${escape(footer)} <a href="${escape(s.stopUrl)}" style="color:#8b8b8b">Stop these emails</a></p>
</td></tr></table></body></html>`,
  };
}
