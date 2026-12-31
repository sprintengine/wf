/**
 * The Met Office's weather warnings, for Britain's places.
 *
 * Its National Severe Weather Warning Service Open Licence allows them here,
 * free, on conditions this keeps: shown within ten minutes and within five on
 * average, unaltered, with their time of issue, the credit, a link to the Met
 * Office's page and its disclaimer. An hourly job could not, so the site's own
 * worker reads the public feed when it is asked (mcp/pages/worker.ts), and
 * keeps its answer for a minute.
 *
 * The feed names the counties and unitary authorities each warning covers, not
 * its outline, so a place takes a warning that names its county or a unitary
 * authority inside it: sometimes one a few miles off, never one short.
 *
 * It has no marine warnings: the Met Office's gale and strong wind warnings
 * for coastal waters are not in it.
 */
import type { MetWarning, WarningsManifest } from "./warnings.js";

export const UK_WARNINGS_PATH = "api/uk-warnings";
export const UK_WARNINGS_FEED =
  "https://www.metoffice.gov.uk/public/data/PWSCache/WarningsRSS/Region/UK";
export const MET_OFFICE_WARNINGS_PAGE =
  "https://weather.metoffice.gov.uk/warnings-and-advice/uk-warnings";
/** The licence's own words. */
export const MET_OFFICE_DISCLAIMER =
  "Time delays between this website and the metoffice.gov.uk domain are possible. For the most up-to-date awareness information as published by the Met Office, please refer to https://www.metoffice.gov.uk/";
export const metOfficeCredit = (year: number) =>
  `Met Office Weather Warnings, © British Crown copyright ${year}, Met Office`;

/**
 * The authorities the Met Office names, by the county a riding place has
 * (data/locations/gb-riding-places.json). A county not here is its own name.
 */
const AUTHORITIES: Record<string, readonly string[]> = {
  Aberdeen: ["Aberdeen", "Aberdeen City"],
  Anglesey: ["Isle of Anglesey", "Anglesey"],
  Cambridgeshire: ["Cambridgeshire", "Peterborough"],
  Cornwall: ["Cornwall", "Isles of Scilly"],
  "County Durham": [
    "Durham",
    "County Durham",
    "Darlington",
    "Hartlepool",
    "Stockton-on-Tees",
  ],
  Cumbria: ["Cumbria", "Cumberland", "Westmorland and Furness"],
  Derbyshire: ["Derbyshire", "Derby"],
  Devon: ["Devon", "Plymouth", "Torbay"],
  Dorset: [
    "Dorset",
    "Bournemouth Christchurch and Poole",
    "Bournemouth",
    "Christchurch and Poole",
    "Poole",
  ],
  Dundee: ["Dundee", "Dundee City"],
  "East Sussex": ["East Sussex", "Brighton and Hove"],
  "East Yorkshire": [
    "East Riding of Yorkshire",
    "East Yorkshire",
    "Kingston upon Hull",
  ],
  Edinburgh: ["Edinburgh", "City of Edinburgh"],
  Essex: ["Essex", "Southend-on-Sea", "Thurrock"],
  Hampshire: ["Hampshire", "Portsmouth", "Southampton"],
  Kent: ["Kent", "Medway"],
  Lancashire: ["Lancashire", "Blackpool", "Blackburn with Darwen"],
  Lincolnshire: [
    "Lincolnshire",
    "North East Lincolnshire",
    "North Lincolnshire",
  ],
  Merseyside: ["Merseyside", "Halton"],
  "Na h-Eileanan Siar": ["Na h-Eileanan Siar", "Eilean Siar", "Western Isles"],
  "North Yorkshire": [
    "North Yorkshire",
    "Redcar and Cleveland",
    "Middlesbrough",
  ],
  Orkney: ["Orkney Islands", "Orkney"],
  "Scottish Borders": ["Scottish Borders", "Borders"],
  Shetland: ["Shetland Islands", "Shetland"],
  Somerset: ["Somerset", "North Somerset", "Bath and North East Somerset"],
  Surrey: ["Surrey", "Windsor and Maidenhead"],
  "Tyne and Wear": [
    "Tyne and Wear",
    "Gateshead",
    "Newcastle upon Tyne",
    "North Tyneside",
    "South Tyneside",
    "Sunderland",
  ],
};

/** A name as it is compared: "Bournemouth, Christchurch & Poole" and its like alike. */
const key = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z]+/g, " ")
    .trim();

const CODE = "UK:";
/** "Cornwall" from "UK:Cornwall", or null for one of Met Éireann's codes. */
export const ukAreaName = (code: string) =>
  code.startsWith(CODE) ? code.slice(CODE.length) : null;

/** Whether a warning's area reaches a place of this county. */
export function ukAreaCovers(code: string, county: string): boolean {
  const area = ukAreaName(code);
  if (area === null) return false;
  return (AUTHORITIES[county.trim()] ?? [county]).some(
    (name) => key(name) === key(area),
  );
}

// ---- the feed ------------------------------------------------------------------

const ENTITY: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};
const text = (xml: string, tag: string): string => {
  const found = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(
    xml,
  );
  if (!found) throw new Error(`The Met Office's feed has no ${tag}`);
  return found[1]
    .replace(/&(#39|[a-z]+);/g, (whole, name: string) => ENTITY[name] ?? whole)
    .trim();
};

const LONDON = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});
/** A clock time in London as an instant. */
function london(y: number, month: number, d: number, h: number, min: number) {
  const wall = Date.UTC(y, month, d, h, min);
  const parts = Object.fromEntries(
    LONDON.formatToParts(wall).map((p) => [p.type, Number(p.value)]),
  );
  const shown = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );
  return wall - (shown - wall);
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** "0300 Fri 01 Jan", which names no year: the one nearest the feed's own date. */
function moment(said: string, near: number): number {
  const m = /^(\d{2})(\d{2}) \w{3} (\d{1,2}) (\w{3})/.exec(said.trim());
  const month = m ? MONTHS.indexOf(m[4].toLowerCase()) : -1;
  if (!m || month < 0) throw new Error(`Not a time: ${said}`);
  const year = new Date(near).getUTCFullYear();
  return [year - 1, year, year + 1]
    .map((y) => london(y, month, Number(m[3]), Number(m[1]), Number(m[2])))
    .reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
}

const SEVERITY: Record<string, string> = {
  yellow: "Moderate",
  amber: "Severe",
  red: "Extreme",
};

/**
 * The feed as the site reads warnings, every one in the Met Office's words. It
 * throws at anything it does not know: a feed that cannot be read must never
 * pass for one with no warnings.
 */
export function readMetOfficeFeed(xml: string, now: number): WarningsManifest {
  const [head, ...items] = xml.split(/<item>/);
  if (!/<rss\b/.test(head) || !/^Met Office warnings/.test(text(head, "title")))
    throw new Error("Not the Met Office's warnings feed");
  if (!/<\/rss>\s*$/.test(xml)) throw new Error("The feed is cut short");
  const issuedAt = Date.parse(text(head, "pubDate"));
  if (!Number.isFinite(issuedAt)) throw new Error("The feed has no date");
  const issued = new Date(issuedAt).toISOString();
  const warnings = items.map((item, id): MetWarning => {
    const headline = text(item, "title");
    const description = text(item, "description");
    const said = /^(yellow|amber|red) warning of (.+?) affecting (.+)$/i.exec(
      headline,
    );
    const where = /^.*?: (.+) valid from (.+?) to (.+)$/s.exec(description);
    if (!said || !where) throw new Error(`Not a warning: ${headline}`);
    const onset = moment(where[2], issuedAt);
    const expiry = moment(where[3], issuedAt);
    if (expiry < onset) throw new Error(`${headline} ends before it starts`);
    const level = said[1].toLowerCase();
    return {
      id,
      capId: `${/[?&#]id=([0-9a-f-]+)/i.exec(text(item, "link"))?.[1] ?? id}:${key(said[3]).replace(/ /g, "-")}`,
      issuer: "met-office",
      type: said[2],
      severity: SEVERITY[level],
      certainty: "",
      level,
      issued,
      updated: issued,
      onset: new Date(onset).toISOString(),
      expiry: new Date(expiry).toISOString(),
      headline,
      description,
      status: "Warning",
      regions: where[1].split(/,\s*/).map((name) => `${CODE}${name.trim()}`),
    };
  });
  const at = new Date(now).toISOString();
  return {
    schemaVersion: 1,
    kind: "warnings",
    model: "warnings",
    issuer: "met-office",
    run: at.slice(0, 13).replace(/\D/g, ""),
    runTime: at,
    generatedAt: at,
    sourceUrl: UK_WARNINGS_FEED,
    attribution: metOfficeCredit(new Date(issuedAt).getUTCFullYear()),
    warnings: warnings.filter((w) => Date.parse(w.expiry) > now),
  };
}
