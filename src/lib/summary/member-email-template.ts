// The email a member gets when their church approves a sermon. No scripture
// text: that stays with signed-in members, in the app.
//
// Laid out in bands that run the full width of the window (a black header,
// a grey "Powered by", a black footer) with the sermon itself in a white box
// 600px wide between them. Tables and inline styles throughout, as email
// programs need; fonts fall back to the reader's own sans-serif.

import { SITE_URL, SOCIAL } from "@/lib/brand";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const OVERVIEW_CHARS = 280;

export function shortOverview(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= OVERVIEW_CHARS) return clean;
  const cut = clean.slice(0, OVERVIEW_CHARS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1))}…`;
}

// ReedArk's colours and type, as the app has them.
const INK = "#121212";
const GREEN = "#1ed760";
const PAGE = "#f6f6f6";
const MUTED = "#5e5e5e";
const LINE = "#e3e3e3";
const FONT = "'Geist','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** A band the full width of the window, its content in a 600px column. */
const band = (bg: string, padding: string, inner: string) =>
  `<tr><td align="center" bgcolor="${bg}" style="background-color:${bg};padding:${padding}">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%">${inner}</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>`;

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
  const at = new Date(s.preachedAt);
  const date = at.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  // "Sunday sermon", or "Wednesday sermon" for a midweek service.
  const day = at.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const shortDate = at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const byline = [s.preacher, date].filter(Boolean).join(" · ");
  const overview = shortOverview(s.overview);
  const hello = s.firstName.trim() ? `Hi ${s.firstName.trim()},` : "Hello,";
  const intro = `${s.churchName} has shared a new sermon.`;
  const footer = `You're getting this because you joined ${s.churchName} on ReedArk.`;
  const site = SITE_URL.replace(/\/$/, "");
  const preheader = `${s.title}${s.preacher ? `, by ${s.preacher}` : ""}. Ready to read from ${s.churchName}.`;

  const header = band(
    INK,
    "52px 24px 48px",
    `<tr><td class="px" style="padding:0 24px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#b3b3b3">${escape(s.churchName)}</td></tr>
<tr><td class="px h1" style="padding:14px 24px 0;font-family:${FONT};font-size:48px;line-height:52px;mso-line-height-rule:exactly;font-weight:800;letter-spacing:-1.5px;color:#ffffff">${escape(day)} sermon</td></tr>
<tr><td class="px" style="padding:6px 24px 0;font-family:${FONT};font-size:18px;line-height:24px;mso-line-height-rule:exactly;font-weight:700;color:${GREEN}">is ready</td></tr>`,
  );

  const content = band(
    PAGE,
    "0 12px",
    `<tr><td bgcolor="#ffffff" class="box" style="background-color:#ffffff;border-radius:0 0 14px 14px;padding:40px 44px 44px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED}">${escape(shortDate)}</td></tr>
<tr><td class="title" style="padding-top:12px;font-family:${FONT};font-size:28px;line-height:34px;mso-line-height-rule:exactly;font-weight:800;letter-spacing:-0.5px;color:${INK}">${escape(s.title)}</td></tr>
${s.preacher ? `<tr><td style="padding-top:10px;font-family:${FONT};font-size:15px;line-height:22px;font-weight:600;color:${INK}">${escape(s.preacher)}</td></tr>` : ""}
<tr><td style="padding:24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="${LINE}" style="font-size:0;line-height:0;background-color:${LINE}">&nbsp;</td></tr></table></td></tr>
<tr><td style="font-family:${FONT};font-size:16px;line-height:26px;mso-line-height-rule:exactly;color:#3d3d3d">${escape(overview)}</td></tr>
<tr><td style="padding-top:30px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${GREEN}" style="background-color:${GREEN};border-radius:10px">
<a href="${escape(s.readUrl)}" style="display:block;padding:14px 30px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#000000;text-decoration:none;border-radius:10px">Read the sermon</a>
</td></tr></table>
</td></tr>
</table>
</td></tr>`,
  );

  const powered = band(
    PAGE,
    "44px 24px 48px",
    `<tr><td align="center"><a href="${site}" style="text-decoration:none"><img src="${site}/brand/email-logo.png" width="150" height="26" alt="ReedArk" style="display:block;border:0;width:150px;height:auto"></a></td></tr>
<tr><td align="center" style="padding-top:14px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED}">Powered by ReedArk</td></tr>`,
  );

  const social = SOCIAL.map(
    (x) => `<td style="padding:0 12px;font-family:${FONT};font-size:14px;line-height:20px;font-weight:700"><a href="${escape(x.url)}" style="color:#ffffff;text-decoration:none">${escape(x.name)}</a></td>`,
  ).join("");
  const foot = band(
    INK,
    "36px 24px 36px",
    `<tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${social}</tr></table></td></tr>
<tr><td align="center" style="padding:24px 12px 0;font-family:${FONT};font-size:13px;line-height:20px;color:#b3b3b3">${escape(footer)}</td></tr>
<tr><td align="center" style="padding-top:10px;font-family:${FONT};font-size:12px;line-height:18px"><a class="stop" href="${escape(s.stopUrl)}" style="color:#8b8b8b;text-decoration:none">Stop these emails</a></td></tr>`,
  );

  return {
    subject: `New sermon from ${s.churchName}: ${s.title}`,
    text: `${hello}\n\n${intro}\n\n${s.title}\n${byline}\n\n${overview}\n\nRead the sermon: ${s.readUrl}\n\n${footer}\nStop these emails: ${s.stopUrl}`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escape(s.title)}</title>
<style>body{margin:0;padding:0}.stop:hover{text-decoration:underline!important}@media (max-width:620px){.px{padding-left:8px!important;padding-right:8px!important}.h1{font-size:38px!important;line-height:42px!important}.title{font-size:24px!important;line-height:30px!important}.box{padding:32px 24px 36px!important}}</style></head>
<body style="margin:0;padding:0;background-color:${PAGE}">
<span style="display:none;font-size:1px;color:${PAGE};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">${escape(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE}" style="background-color:${PAGE}">
${header}
${content}
${powered}
${foot}
</table></body></html>`,
  };
}
