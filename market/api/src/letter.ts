/** The email the site's team gets when a listing is reported. */
import {
  linkRow,
  page,
  rowsOf,
  type Letter,
  type Mailer,
} from "../../../site/api/mail.js";
import { REPORT_REASONS, type ReportReason } from "../../shared/types.js";

/** Where the site's team is written to. */
export interface TeamMail {
  siteUrl: string;
  to: string;
  send: Mailer;
}

/** Who sent the report is left to the Reports tab, for the team alone. */
export function reportLetter(
  site: string,
  {
    listing,
    reason,
    note,
  }: {
    listing: { id: string; title: string };
    reason: ReportReason;
    note: string | null;
  },
): Letter {
  // The title is a member's own words, and a subject is one line.
  const title = listing.title.replace(/\s+/g, " ");
  const why = REPORT_REASONS.find((r) => r.id === reason)!.label;
  const rows: [string, string][] = [
    ["Listing", title],
    ["Reason", why],
  ];
  if (note) rows.push(["Note", note]);
  const reports = `${site}/market/me/reports`;
  const ad = `${site}/market/listing/${listing.id}`;
  const heading = "A listing was reported";
  return {
    subject: `Reported: ${title}`,
    text: `${heading}\n\n${rows.map(([name, value]) => `${name}: ${value}`).join("\n")}\n\nDecide what to do: ${reports}\nSee the listing: ${ad}\n`,
    html: page(site, {
      heading,
      preview: `${title}: ${why}`,
      body: `${rowsOf(rows)}
${linkRow(reports, "Decide what to do")}
${linkRow(ad, "See the listing")}`,
    }),
  };
}
