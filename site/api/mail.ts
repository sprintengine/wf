/**
 * The emails the site sends: the code someone signs in with, and one welcome
 * when they have joined. Words and markup only; clerkMail.ts says when each
 * goes, a rider's video and a reported listing have their own
 * (videos/api/letter.ts, market/api/src/letter.ts), and the Worker sends them
 * (market/api/cloudflare/worker.ts).
 *
 * Tables, inline styles and PNGs, because that is what mail programs agree
 * on. The pictures are drawn by scripts/email-art.mjs into public/email/.
 */
export interface Letter {
  subject: string;
  html: string;
  text: string;
}

/** Sends one letter to one person, or throws. */
export type Mailer = (to: string, letter: Letter) => Promise<void>;

const FONT =
  "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** The sea scene's colours (ui/theme.css), which are the pictures' too. */
const COLOUR = {
  ground: "#0c1a1f",
  code: "#13434c",
  line: "#1d3a41",
  accent: "#ff9ad3",
  ink: "#f1f5f4",
  body: "#b4c5c7",
};

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export const paragraph = (text: string) =>
  `<p style="margin:12px 0 0;font:400 16px/25px ${FONT};color:${COLOUR.body}">${escape(text)}</p>`;

/** Names on the left, what each is on the right. */
export const rowsOf = (rows: readonly (readonly [string, string])[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 6px">
${rows
  .map(
    ([name, value]) =>
      `<tr><td width="72" valign="top" style="padding:4px 0;font:400 15px/22px ${FONT};color:#8fa5a8">${escape(name)}</td><td valign="top" style="padding:4px 0;font:400 15px/22px ${FONT};color:${COLOUR.ink}">${escape(value)}</td></tr>`,
  )
  .join("\n")}
</table>`;

export const linkRow = (href: string, words: string) =>
  `<p style="margin:12px 0 0;font:600 16px/25px ${FONT}"><a href="${escape(href)}" style="color:${COLOUR.accent};text-decoration:none">${escape(words)}</a></p>`;

/** The picture, a heading and what is under it. `preview` is the line an inbox shows. */
export const page = (
  site: string,
  {
    heading,
    preview,
    body,
  }: { heading: string; preview: string; body: string },
) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="dark">
<title>${escape(heading)}</title>
<style>@media (max-width:600px){.page{padding:0!important;background:${COLOUR.ground}!important}.words{padding:12px 24px 32px!important}}</style>
</head>
<body style="margin:0;padding:0">
<div style="display:none;max-height:0;overflow:hidden">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="page" align="center" style="padding:32px 0;background:#eef1f1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${COLOUR.ground}">
<tr><td><a href="${site}/"><img src="${site}/email/sea.png" width="600" alt="wingfoil.ie" style="display:block;width:100%;height:auto;border:0;font:600 28px/60px ${FONT};color:${COLOUR.ink}"></a></td></tr>
<tr><td class="words" align="left" style="padding:16px 40px 40px">
<h1 style="margin:0;font:600 24px/32px ${FONT};color:${COLOUR.ink}">${escape(heading)}</h1>
${body}
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;

/** `returning` is someone who has an account already. */
export function codeLetter(
  site: string,
  { code, returning }: { code: string; returning: boolean },
): Letter {
  const heading = returning
    ? "Welcome back"
    : "You're almost done creating your account";
  const how = "Enter this code at wingfoil.ie to complete sign-in.";
  const care =
    "Don't share this code with anyone. If you didn't try to sign in, you can ignore this email.";
  return {
    subject: `${code} is your wingfoil.ie code`,
    text: `${heading}\n\n${how}\n\n${code}\n\n${care}\n`,
    html: page(site, {
      heading,
      preview: how,
      body: `${paragraph(how)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 14px"><tr><td align="center" style="padding:20px 0;background:${COLOUR.code};border-radius:10px;font:700 42px/48px ${FONT};letter-spacing:8px;color:#ffffff">${escape(code)}</td></tr></table>
${paragraph(care)}`,
    }),
  };
}

/** The first is only there while the forum is (FEATURE_COMMUNITY). */
const START = [
  {
    art: "people",
    path: "/community",
    title: "Find people to ride with",
    about: "Say when you're heading out and see who else is going.",
  },
  {
    art: "session",
    path: "/track",
    title: "Share a session",
    about: "Add the track from your watch and show how it went.",
  },
  {
    art: "lost",
    path: "/lost-and-found",
    title: "Post lost and found gear",
    about: "Let riders nearby keep an eye out.",
  },
];

export function welcomeLetter(site: string, community = true): Letter {
  const start = START.filter(({ path }) => community || path !== "/community");
  const heading = "Welcome to wingfoil.ie";
  const lead = "You're in. Here's what you can do now:";
  const edge = `border-top:1px solid ${COLOUR.line}`;
  const row = ({ art, path, title, about }: (typeof START)[number]) => {
    const link = (inside: string, style: string) =>
      `<a href="${site}${path}" style="text-decoration:none;${style}">${inside}</a>`;
    return `<tr>
<td width="62" style="${edge};padding:16px 0">${link(`<img src="${site}/email/${art}.png" width="46" height="46" alt="" style="display:block;border:0">`, "")}</td>
<td style="${edge};padding:16px 0">${link(
      `<span style="display:block;font:600 17px/24px ${FONT};color:${COLOUR.accent}">${escape(title)}</span><span style="display:block;font:400 15px/22px ${FONT};color:${COLOUR.body}">${escape(about)}</span>`,
      "display:block",
    )}</td>
<td width="24" align="right" style="${edge};padding:16px 0">${link("&rsaquo;", `font:400 26px/26px ${FONT};color:#8fa5a8`)}</td>
</tr>`;
  };
  return {
    subject: heading,
    text: `${heading}\n\n${lead}\n\n${start
      .map(({ path, title, about }) => `${title}\n${about}\n${site}${path}\n`)
      .join("\n")}`,
    html: page(site, {
      heading,
      preview: start[0].about,
      body: `${paragraph(lead)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;border-bottom:1px solid ${COLOUR.line}">
${start.map(row).join("\n")}
</table>`,
    }),
  };
}
