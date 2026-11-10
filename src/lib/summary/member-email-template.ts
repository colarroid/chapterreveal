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

/** The header band: the church, a big line, a green line under it. */
const headerBand = (churchName: string, big: string, small: string) =>
  band(
    INK,
    "52px 24px 48px",
    `<tr><td class="px" style="padding:0 24px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#b3b3b3">${escape(churchName)}</td></tr>
<tr><td class="px h1" style="padding:14px 24px 0;font-family:${FONT};font-size:48px;line-height:52px;mso-line-height-rule:exactly;font-weight:800;letter-spacing:-1.5px;color:#ffffff">${escape(big)}</td></tr>
<tr><td class="px" style="padding:6px 24px 0;font-family:${FONT};font-size:18px;line-height:24px;mso-line-height-rule:exactly;font-weight:700;color:${GREEN}">${escape(small)}</td></tr>`,
  );

/** The white box between the bands. */
const box = (inner: string) =>
  band(
    PAGE,
    "0 12px",
    `<tr><td bgcolor="#ffffff" class="box" style="background-color:#ffffff;border-radius:0 0 14px 14px;padding:40px 44px 44px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${inner}</table>
</td></tr>`,
  );

const rule = (padding: string) =>
  `<tr><td style="padding:${padding}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="${LINE}" style="font-size:0;line-height:0;background-color:${LINE}">&nbsp;</td></tr></table></td></tr>`;

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${GREEN}" style="background-color:${GREEN};border-radius:10px">
<a href="${escape(href)}" style="display:block;padding:14px 30px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#000000;text-decoration:none;border-radius:10px">${escape(label)}</a>
</td></tr></table>`;

/** The whole email: header, box, "Powered by", footer with the way out. */
function page(o: { title: string; preheader: string; header: string; content: string; footer: string; stopUrl: string }): string {
  const site = SITE_URL.replace(/\/$/, "");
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
<tr><td align="center" style="padding:24px 12px 0;font-family:${FONT};font-size:13px;line-height:20px;color:#b3b3b3">${escape(o.footer)}</td></tr>
<tr><td align="center" style="padding-top:10px;font-family:${FONT};font-size:12px;line-height:18px"><a class="stop" href="${escape(o.stopUrl)}" style="color:#8b8b8b;text-decoration:none">Stop these emails</a></td></tr>`,
  );
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escape(o.title)}</title>
<style>body{margin:0;padding:0}.stop:hover{text-decoration:underline!important}@media (max-width:620px){.px{padding-left:8px!important;padding-right:8px!important}.h1{font-size:38px!important;line-height:42px!important}.title{font-size:24px!important;line-height:30px!important}.box{padding:32px 24px 36px!important}}</style></head>
<body style="margin:0;padding:0;background-color:${PAGE}">
<span style="display:none;font-size:1px;color:${PAGE};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">${escape(o.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE}" style="background-color:${PAGE}">
${o.header}
${o.content}
${powered}
${foot}
</table></body></html>`;
}

const longDate = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDateOf = (at: Date) => at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const helloTo = (firstName: string) => (firstName.trim() ? `Hi ${firstName.trim()},` : "Hello,");
const footerFor = (churchName: string) => `You're getting this because you joined ${churchName} on ReedArk.`;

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
  // "Sunday sermon", or "Wednesday sermon" for a midweek service.
  const day = at.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const byline = [s.preacher, longDate(at)].filter(Boolean).join(" · ");
  const overview = shortOverview(s.overview);
  const hello = helloTo(s.firstName);
  const intro = `${s.churchName} has shared a new sermon.`;
  const footer = footerFor(s.churchName);

  const content = box(`<tr><td style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED}">${escape(shortDateOf(at))}</td></tr>
<tr><td class="title" style="padding-top:12px;font-family:${FONT};font-size:28px;line-height:34px;mso-line-height-rule:exactly;font-weight:800;letter-spacing:-0.5px;color:${INK}">${escape(s.title)}</td></tr>
${s.preacher ? `<tr><td style="padding-top:10px;font-family:${FONT};font-size:15px;line-height:22px;font-weight:600;color:${INK}">${escape(s.preacher)}</td></tr>` : ""}
${rule("24px 0")}
<tr><td style="font-family:${FONT};font-size:16px;line-height:26px;mso-line-height-rule:exactly;color:#3d3d3d">${escape(overview)}</td></tr>
<tr><td style="padding-top:30px">${button(s.readUrl, "Read the sermon")}</td></tr>`);

  return {
    subject: `New sermon from ${s.churchName}: ${s.title}`,
    text: `${hello}\n\n${intro}\n\n${s.title}\n${byline}\n\n${overview}\n\nRead the sermon: ${s.readUrl}\n\n${footer}\nStop these emails: ${s.stopUrl}`,
    html: page({
      title: s.title,
      preheader: `${s.title}${s.preacher ? `, by ${s.preacher}` : ""}. Ready to read from ${s.churchName}.`,
      header: headerBand(s.churchName, `${day} sermon`, "is ready"),
      content,
      footer,
      stopUrl: s.stopUrl,
    }),
  };
}

/**
 * Several sermons in one email: a church sends its members one email a day,
 * so what's approved after the first waits and goes together the next
 * morning (lib/summary/member-email.ts). Each with its date, title and
 * preacher and a link; one button to them all.
 */
export function memberSermonsEmail(s: {
  churchName: string;
  firstName: string;
  sermons: { title: string; preacher: string | null; preachedAt: string; readUrl: string }[];
  allUrl: string;
  stopUrl: string;
}) {
  const n = s.sermons.length;
  const hello = helloTo(s.firstName);
  const intro = `${s.churchName} has shared ${n} new sermons.`;
  const footer = footerFor(s.churchName);
  const rows = s.sermons
    .map((x, i) => {
      const at = new Date(x.preachedAt);
      return `${i ? rule("22px 0") : ""}<tr><td style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED}">${escape(shortDateOf(at))}</td></tr>
<tr><td style="padding-top:8px;font-family:${FONT};font-size:21px;line-height:27px;mso-line-height-rule:exactly;font-weight:800;letter-spacing:-0.3px"><a href="${escape(x.readUrl)}" style="color:${INK};text-decoration:none">${escape(x.title)}</a></td></tr>
<tr><td style="padding-top:6px;font-family:${FONT};font-size:14px;line-height:20px;color:${MUTED}">${x.preacher ? `${escape(x.preacher)} · ` : ""}<a href="${escape(x.readUrl)}" style="color:#0e8a3e;font-weight:700;text-decoration:none">Read</a></td></tr>`;
    })
    .join("\n");
  const list = s.sermons.map((x) => `${x.title}\n${[x.preacher, longDate(new Date(x.preachedAt))].filter(Boolean).join(" · ")}\n${x.readUrl}`).join("\n\n");

  return {
    subject: `${n} new sermons from ${s.churchName}`,
    text: `${hello}\n\n${intro}\n\n${list}\n\nAll sermons: ${s.allUrl}\n\n${footer}\nStop these emails: ${s.stopUrl}`,
    html: page({
      title: `${n} new sermons from ${s.churchName}`,
      preheader: `${s.sermons.map((x) => x.title).join(" · ")}. Ready to read from ${s.churchName}.`,
      header: headerBand(s.churchName, `${n} new sermons`, "are ready"),
      content: box(`${rows}
<tr><td style="padding-top:30px">${button(s.allUrl, "See all sermons")}</td></tr>`),
      footer,
      stopUrl: s.stopUrl,
    }),
  };
}
