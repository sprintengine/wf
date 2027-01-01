/**
 * The sections of wingfoil.ie, and which one a URL belongs to.
 *
 * There are four apps on one origin — the wind map, the second-hand gear
 * marketplace, the community and the page that adds the forecast to an AI
 * assistant — and `src/main.tsx` picks between them from
 * the pathname at load time (and a fifth bundle, a riding place's spot page,
 * which belongs to the map section; see `isSpotPath` below). That single fact is why this module exists twice
 * over: it is what the entry point matches on, and it is what the shared site
 * menu marks as the current section, so the two can never disagree about where
 * the reader is.
 *
 * It is also why `href` is an absolute path rather than a router target.
 * Crossing sections swaps the bundle, which is a page load, not a push.
 *
 * There is deliberately no path-to-section helper here. Each app already knows
 * which section it is and tells the menu; a second way of answering the same
 * question is a second answer waiting to disagree with the entry point.
 *
 * Deliberately free of React, the DOM and every app: the map, the marketplace
 * and the community each import it, and none drags another along.
 */

export type SiteSectionId =
  | "map"
  | "market"
  | "community"
  | "lost-found"
  | "sessions"
  | "friends"
  | "leaderboards"
  | "contributions"
  | "add-webcam"
  | "ai";

export interface SiteSection {
  id: SiteSectionId;
  /** Always absolute: crossing sections is a full page load. */
  href: string;
  label: string;
}

/** In menu order. The map is the product, so the map is first. */
export const SITE_SECTIONS: readonly SiteSection[] = [
  { id: "map", href: "/", label: "Wind map" },
  { id: "market", href: "/market", label: "Marketplace" },
  { id: "community", href: "/community", label: "Community" },
  { id: "lost-found", href: "/lost-and-found", label: "Lost and found" },
  { id: "sessions", href: "/dashboard", label: "Your activities" },
  { id: "friends", href: "/friends", label: "Friends" },
  { id: "leaderboards", href: "/leaderboards", label: "Leaderboards" },
  { id: "contributions", href: "/contributions", label: "Your contributions" },
  { id: "add-webcam", href: "/add-webcam", label: "Add a webcam" },
  { id: "ai", href: "/ai", label: "Use with AI" },
];

/** The sections a build may leave out (shared/web/features.ts). */
export interface SwitchedSections {
  market: boolean;
  community: boolean;
  comments?: boolean;
  lostFound?: boolean;
  events?: boolean;
  sessions?: boolean;
  points?: boolean;
}

/**
 * The menu's sections with the switched-off ones left out (the features are
 * passed in, shared/web/features.ts, so this module stays free of the build's
 * environment: vite.config.ts imports it).
 */
export function siteSections(
  features: SwitchedSections,
): readonly SiteSection[] {
  return SITE_SECTIONS.filter(
    (section) =>
      (section.id !== "market" || features.market) &&
      (section.id !== "community" || features.community) &&
      (section.id !== "lost-found" || features.lostFound) &&
      (section.id !== "contributions" || features.points) &&
      (section.id !== "add-webcam" || features.comments) &&
      ((section.id !== "sessions" &&
        section.id !== "friends" &&
        section.id !== "leaderboards") ||
        features.sessions),
  );
}

/**
 * Whether a path is a section's that is switched off in this build: the
 * marketplace's, the community's, lost and found's or an event's, with that
 * feature off. The host still
 * answers it with the app (public/_redirects), and the entry point sends the
 * reader on to the map at `/` rather than draw the map under an address that
 * names a page that is not there.
 */
export function isSwitchedOffPath(
  pathname: string,
  features: SwitchedSections,
): boolean {
  return (
    (!features.market && isMarketPath(pathname)) ||
    (!features.community && isCommunityPath(pathname)) ||
    (!accountHref(features) && isAccountPath(pathname)) ||
    (!features.lostFound && isLostFoundPath(pathname)) ||
    (!hasNotifications(features) && isNotificationsPath(pathname)) ||
    (!features.events && isEventPath(pathname)) ||
    (!features.points && isPointsPath(pathname)) ||
    (!features.comments && isAddWebcamPath(pathname)) ||
    (!features.sessions &&
      (isRidersPath(pathname) ||
        isSharedSessionPath(pathname) ||
        isAwardPath(pathname)))
  );
}

/** `/market` and everything under it — but not `/marketplace-of-ideas`. */
const MARKET_PATH = /^\/market(\/|$)/;

export function isMarketPath(pathname: string): boolean {
  return MARKET_PATH.test(pathname);
}

/** `/community` and everything under it — but not `/community-guidelines`. */
const COMMUNITY_PATH = /^\/community(\/|$)/;

export function isCommunityPath(pathname: string): boolean {
  return COMMUNITY_PATH.test(pathname);
}

/**
 * A rider's account, a page with its parts listed beside them (src/
 * AccountPages.tsx). Their activities, friends, contributions and settings are
 * parts of it at the addresses they have always had.
 */
export const ACCOUNT_HREF = "/account";
const ACCOUNT_PATH = /^\/account(\/|$)/;

export function isAccountPath(pathname: string): boolean {
  return ACCOUNT_PATH.test(pathname);
}

export const accountPartHref = (part: "general" | "events") =>
  `${ACCOUNT_HREF}#${part}`;

/** Any page of the account's, whichever address it has. */
export const isAccountAreaPath = (pathname: string) =>
  isAccountPath(pathname) ||
  isSettingsPath(pathname) ||
  /^\/(dashboard|friends|contributions)(\/|$)/.test(pathname);

/**
 * What has happened at a rider's favourite spots and to what they wrote
 * (spot/web/notifications). There are some while there is anything to hear of.
 */
export const NOTIFICATIONS_HREF = "/notifications";
const NOTIFICATIONS_PATH = /^\/notifications(\/|$)/;
export const isNotificationsPath = (pathname: string) =>
  NOTIFICATIONS_PATH.test(pathname);
export const hasNotifications = (
  features: Pick<SwitchedSections, "comments" | "events">,
) => Boolean(features.comments || features.events);

/** What a rider has earned for helping, and `/points`, how it works: spot/web/points. */
export const CONTRIBUTIONS_HREF = "/contributions";
export const POINTS_HREF = "/points";
const POINTS_PATH = /^\/(contributions|points)(\/|$)/;

export function isPointsPath(pathname: string): boolean {
  return POINTS_PATH.test(pathname);
}

/** Filming a view for a webcam, at a spot or anywhere: spot/web/video. */
export const ADD_WEBCAM_HREF = "/add-webcam";
const ADD_WEBCAM_PATH = /^\/add-webcam(\/|$)/;

export function isAddWebcamPath(pathname: string): boolean {
  return ADD_WEBCAM_PATH.test(pathname);
}

export const addWebcamHref = (spotId: string) =>
  `${ADD_WEBCAM_HREF}?spot=${encodeURIComponent(spotId)}`;

/** Lost and found, and `/lost-and-found/<id>`, one report on its own. */
export const LOST_FOUND_HREF = "/lost-and-found";
const LOST_FOUND_PATH = /^\/lost-and-found(\/|$)/;

export function isLostFoundPath(pathname: string): boolean {
  return LOST_FOUND_PATH.test(pathname);
}

export const lostFoundHref = (id: string) => `${LOST_FOUND_HREF}/${id}`;

/** What is lost and found at one spot. */
export const spotLostFoundHref = (spotId: string) =>
  `${LOST_FOUND_HREF}?spot=${encodeURIComponent(spotId)}`;

/** The form for something lost or found, already open, and at a spot when one is given. */
export const newReportHref = (kind: "lost" | "found", spotId?: string) =>
  `${LOST_FOUND_HREF}?new=${kind}${spotId ? `&spot=${encodeURIComponent(spotId)}` : ""}`;

export function newReportKind(search: string): "lost" | "found" | null {
  const kind = new URLSearchParams(search).get("new");
  return kind === "lost" || kind === "found" ? kind : null;
}

/** The report a path names, or null for the whole list. */
export const reportIdFromPath = (pathname: string): string | null =>
  /^\/lost-and-found\/([0-9a-z]+)\/?$/.exec(pathname)?.[1] ?? null;

/** An event's own page, `/event/<id>`: a bundle of its own, spot/web/events. */
const EVENT_PATH = /^\/event(\/|$)/;

export function isEventPath(pathname: string): boolean {
  return EVENT_PATH.test(pathname);
}

export const eventHref = (id: string) => `/event/${id}`;

export const eventIdFromPath = (pathname: string): string | null =>
  /^\/event\/([0-9a-z]+)\/?$/.exec(pathname)?.[1] ?? null;

/** `/ai` and everything under it — but not `/aid` or `/air`. */
const AI_PATH = /^\/ai(\/|$)/;

export function isAiPath(pathname: string): boolean {
  return AI_PATH.test(pathname);
}

/**
 * `/spot`, `/spot/brandon` and `/spot/brandon/` — but not `/spots` or
 * `/spotify` — and `/stars`, "Our model, explained", which is a page of the same
 * bundle. Both belong to the map section (the menu marks the map as current
 * there) but are a bundle of their own, so the entry point matches them here
 * beside the sections it also splits off.
 */
const SPOT_PATH = /^\/(spot|stars)(\/|$)/;

export function isSpotPath(pathname: string): boolean {
  return SPOT_PATH.test(pathname);
}

/**
 * A rider's saved sessions (`/dashboard`), what another has published
 * (`/riders/<handle>`), their friends and the leaderboards: one bundle, spot/web/riders.
 */
export const DASHBOARD_HREF = "/dashboard";
export const LEADERBOARDS_HREF = "/leaderboards";
export const riderHref = (handle: string) =>
  `/riders/${encodeURIComponent(handle)}`;
/** One of a rider's activities, open on their page, or on the dashboard for null. */
export const riderActivityHref = (handle: string | null, id: string) =>
  `${handle === null ? DASHBOARD_HREF : riderHref(handle)}?activity=${encodeURIComponent(id)}`;
export const activityFromSearch = (search: string): string | null =>
  new URLSearchParams(search).get("activity");
const RIDERS_PATH = /^\/(dashboard|friends|leaderboards|riders)(\/|$)/;
export const isRidersPath = (pathname: string) => RIDERS_PATH.test(pathname);
export const isLeaderboardsPath = (pathname: string) =>
  /^\/leaderboards(\/|$)/.test(pathname);
export const FRIENDS_HREF = "/friends";
export const isFriendsPath = (pathname: string) =>
  /^\/friends(\/|$)/.test(pathname);
/** The link a rider sends to be added: whoever opens it is asked to. */
export const friendHref = (code: string) =>
  `${FRIENDS_HREF}?add=${encodeURIComponent(code)}`;
export const friendFromSearch = (search: string): string | null =>
  new URLSearchParams(search).get("add") || null;
/** The rider a path names, or null. */
export const riderFromPath = (pathname: string): string | null =>
  /^\/riders\/([a-z0-9-]+)\/?$/i.exec(pathname)?.[1] ?? null;

/** `/track`, a session from a file, on the chart: a bundle of its own. */
export const TRACK_HREF = "/track";
const TRACK_PATH = /^\/track(\/|$)/;

/** The page of a session that is on the map, `/activity/<id>`: a bundle of its own. */
const SESSION_PATH = /^\/activity(\/|$)/;
export const isSharedSessionPath = (pathname: string) =>
  SESSION_PATH.test(pathname);
export const sharedSessionHref = (id: string) =>
  `/activity/${encodeURIComponent(id)}`;
/** The page of an award its rider has shared, `/award/<id>`. */
const AWARD_PATH = /^\/award(\/|$)/;
export const isAwardPath = (pathname: string) => AWARD_PATH.test(pathname);
export const awardHref = (id: string) => `/award/${encodeURIComponent(id)}`;
export const awardFromPath = (pathname: string): string | null =>
  /^\/award\/([0-9a-z]+)\/?$/.exec(pathname)?.[1] ?? null;
export const sharedSessionFromPath = (pathname: string): string | null =>
  /^\/activity\/([0-9a-z]+)\/?$/.exec(pathname)?.[1] ?? null;

export function isTrackPath(pathname: string): boolean {
  return TRACK_PATH.test(pathname);
}

/**
 * The site's information pages: how it handles your data, its terms of use,
 * and how to get help. Each is a page of one small bundle (info/web), which
 * none of the map, the spot pages or the sections load.
 */
export type InfoPageId = "privacy" | "terms" | "support";

export interface InfoPage {
  id: InfoPageId;
  href: string;
  /** Its name in a short list of links (the site menu's foot). */
  label: string;
  /** Its heading, and the title of its tab. */
  title: string;
}

export const INFO_PAGES: readonly InfoPage[] = [
  { id: "privacy", href: "/privacy", label: "Privacy", title: "Privacy" },
  { id: "terms", href: "/terms", label: "Terms", title: "Terms of use" },
  {
    id: "support",
    href: "/support",
    label: "Support",
    title: "Help and support",
  },
];

/** `/privacy`, `/terms`, `/support` and under each — but not `/privacy-x`. */
const INFO_PATH = /^\/(privacy|terms|support)(\/|$)/;

export function isInfoPath(pathname: string): boolean {
  return INFO_PATH.test(pathname);
}

/** The information page a path is, or null for any other path. */
export function infoPageOf(pathname: string): InfoPageId | null {
  return (INFO_PATH.exec(pathname)?.[1] as InfoPageId | undefined) ?? null;
}

/**
 * The spot finder, the home page: the rider's riding places as cards, the
 * best of their week first, each with today hour by hour and the next five
 * days, with the chart beside them on a wide screen. Since 26 October 2026 it
 * is the site's root; it was at `/spots` before, and that address is still
 * read and sent on to the root (`OLD_FINDER_HREF`, src/lastView.ts).
 */
export const FINDER_HREF = "/";

/** The spot finder's address until 26 October 2026, still answered. */
export const OLD_FINDER_HREF = "/spots";

const OLD_FINDER_PATH = /^\/spots(\/|$)/;

/** `/spots` and under it: the spot finder's old address. */
export function isOldFinderPath(pathname: string): boolean {
  return OLD_FINDER_PATH.test(pathname);
}

/**
 * The full chart: the menu's Chart and every way back named Chart. It is the
 * home page with the chart opened over the list to the whole screen
 * (src/App.tsx). An address on the root that names a spot (`/?spot=keel`)
 * goes on to the spot's own page. `/?chart`, the chart's word until
 * 26 October 2026, is read as this one.
 */
export const MAP_PARAM = "map";
export const CHART_HREF = `/?${MAP_PARAM}`;
/** The full chart's word before 26 October 2026, still read. */
export const OLD_CHART_PARAM = "chart";

/** Whether an address on this origin asks for the full chart by name. */
export function asksChart(url: { pathname: string; search: string }) {
  if (url.pathname !== "/") return false;
  const query = new URLSearchParams(url.search);
  return query.has(MAP_PARAM) || query.has(OLD_CHART_PARAM);
}

/**
 * Whether the page before this one was the spot finder, from the address the
 * browser says the reader came from (`document.referrer`): this site's root,
 * and not the full chart. A spot page's way back then steps back in the
 * history, so the finder is as the rider left it (its tab, how far down its
 * list); otherwise it is a link to the finder.
 */
export function cameFromFinder(referrer: string, origin: string): boolean {
  let from: URL;
  try {
    from = new URL(referrer);
  } catch {
    return false;
  }
  return from.origin === origin && from.pathname === "/" && !asksChart(from);
}

/** The map's phone: under this width a spot's link opens its own page. */
export const PHONE_WIDTH = "(max-width: 720px)";

/**
 * A query as an address writes it, with the full chart's word bare (`?map`,
 * not `?map=`), or "" for none.
 */
export function tidySearch(query: URLSearchParams): string {
  const text = query
    .toString()
    .replace(new RegExp(`(^|&)${MAP_PARAM}=(?=&|$)`), `$1${MAP_PARAM}`);
  return text ? `?${text}` : "";
}

/**
 * Settings (src/SettingsParts.tsx), a page drawn over the map: its weeks and its
 * wind models are the map's own. A part of it is a word on its address.
 */
export const SETTINGS_HREF = "/settings";
const SETTINGS_PATH = /^\/settings(\/|$)/;
export const isSettingsPath = (pathname: string) =>
  SETTINGS_PATH.test(pathname);
export const settingsHref = (part: string) => `${SETTINGS_HREF}#${part}`;
/**
 * The words that asked the home page for Settings while it was a dialog on the
 * map, newest first, in links already out there (src/lastView.ts).
 */
export const OLD_SETTINGS_PARAMS: readonly string[] = [
  "settings",
  "customise",
  "options",
];

/**
 * Help (src/HelpPage.tsx), a page drawn over the map: what the map means, part
 * by part, each a word on its address, and the way to the pages that explain
 * the rest.
 */
export const HELP_HREF = "/help";
const HELP_PATH = /^\/help(\/|$)/;
export const isHelpPath = (pathname: string) => HELP_PATH.test(pathname);
export const helpHref = (part: string) => `${HELP_HREF}#${part}`;
/** The word that asked the home page for "About the map" while it was a dialog. */
export const OLD_ABOUT_PARAM = "about";

/**
 * What another page asks the map to open: the tour. It is a word on the home
 * page's address (`/?tour`), read once by the map and taken out of it
 * (src/App.tsx), which opens the chart first, since the tour is the chart's.
 */
export type MapAsk = "tour";
export const MAP_ASKS: readonly MapAsk[] = ["tour"];
/** The address on another page that asks the map for `ask`. */
export const askHref = (ask: MapAsk) => `/?${ask}`;

/** What an address on this origin asks the map to open, if anything. */
export function mapAsk(url: {
  pathname: string;
  search: string;
}): MapAsk | null {
  if (url.pathname !== "/") return null;
  const query = new URLSearchParams(url.search);
  return MAP_ASKS.find((ask) => query.has(ask)) ?? null;
}

/** The site menu's rows that are no section of the site's. */
export type SiteNavId = "chart" | "finder" | "account" | "help";

export interface SiteNavRow {
  id: SiteNavId | Exclude<SiteSectionId, "map">;
  href: string;
  label: string;
  /** Named, and not to be opened yet. */
  soon?: boolean;
}

export interface SiteNavGroup {
  /**
   * The group's short name, for a screen reader. The menu draws no name
   * over a group: space alone sets the groups apart (2026-12-07).
   */
  name: string;
  rows: readonly SiteNavRow[];
}

/**
 * Where a rider sees and changes their account. Null in a build with nothing
 * to sign in for.
 */
export function accountHref(features: SwitchedSections): string | null {
  return features.community ||
    features.market ||
    features.comments ||
    features.lostFound ||
    features.events ||
    features.sessions
    ? ACCOUNT_HREF
    : null;
}

/**
 * The site's navigation, the same menu on every page, in groups: the
 * forecast (the Spot finder, then the chart), what riders share, and at the
 * foot the rider's account and Help, each a page with a list of its own
 * (2027-01-01). A section that is switched off is left out, but for the
 * community, which says that it is coming (2026-12-31), and so is a group with
 * nothing in it. In a build with nothing to sign in for, the account is its
 * settings alone.
 * The chart is the map section's own page, so the map is not a section here.
 */
export function siteNavGroups(
  features: SwitchedSections,
): readonly SiteNavGroup[] {
  const sections = siteSections(features).flatMap((section) =>
    section.id === "map" ? [] : [{ ...section, id: section.id }],
  );
  const some = (...ids: SiteSectionId[]) =>
    ids.flatMap((id) => sections.filter((section) => section.id === id));
  const account = accountHref(features);
  const groups: SiteNavGroup[] = [
    {
      name: "Forecast",
      rows: [
        { id: "finder", href: FINDER_HREF, label: "Spot finder" },
        { id: "chart", href: CHART_HREF, label: "Chart" },
      ],
    },
    {
      name: "Riders",
      rows: [
        ...(features.community
          ? some("community")
          : SITE_SECTIONS.flatMap(({ id, href, label }) =>
              id === "community" ? [{ id, href, label, soon: true }] : [],
            )),
        ...some("add-webcam", "lost-found", "market", "leaderboards"),
      ],
    },
    {
      name: "Yours",
      rows: [
        account
          ? { id: "account", href: account, label: "Your account" }
          : { id: "account", href: SETTINGS_HREF, label: "Settings" },
        { id: "help", href: HELP_HREF, label: "Help" },
      ],
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

/**
 * The page the menu marks as the one you are on: one of the navigation's or
 * of the sections', or none (a spot's page, the spot index).
 */
export type SitePageId =
  | "chart"
  | "finder"
  | "stars"
  | "account"
  | "settings"
  | "help"
  | Exclude<SiteSectionId, "map">;

/** The menu's row for a page that is in the list of another. */
const WITHIN: Partial<Record<SitePageId, SitePageId>> = {
  sessions: "account",
  friends: "account",
  contributions: "account",
  settings: "account",
  stars: "help",
  ai: "help",
};
export const menuRowOf = (page: SitePageId): SitePageId => WITHIN[page] ?? page;

/**
 * Every path that `src/main.tsx` splits off from the map: everything else is
 * the map's. The build's preload hint for the map's chunk (vite.config.ts)
 * reads this list, so the hint and the entry point agree on which paths are
 * the map's; a new section with a bundle of its own goes in it.
 */
export const OWN_BUNDLE_PATHS: readonly RegExp[] = [
  MARKET_PATH,
  COMMUNITY_PATH,
  ACCOUNT_PATH,
  LOST_FOUND_PATH,
  POINTS_PATH,
  ADD_WEBCAM_PATH,
  AI_PATH,
  SPOT_PATH,
  TRACK_PATH,
  RIDERS_PATH,
  EVENT_PATH,
  SESSION_PATH,
  AWARD_PATH,
  INFO_PATH,
  NOTIFICATIONS_PATH,
];

/**
 * An address nothing on the site answers: not the root, no section and not
 * the finder's old address. The entry point draws the site's own missing page
 * there, in the usual top bar. A path with a file behind it never reaches the
 * app, so this only sees what a host fell back on.
 */
export function isMissingPath(pathname: string): boolean {
  if (pathname === "/" || pathname === "/index.html") return false;
  if (
    isOldFinderPath(pathname) ||
    isSettingsPath(pathname) ||
    isHelpPath(pathname)
  )
    return false;
  return !OWN_BUNDLE_PATHS.some((path) => path.test(pathname));
}

/** The page that adds the forecast to an AI assistant. */
export const AI_HREF = "/ai";

/** "Our model, explained": the spot bundle's other page. */
export const STARS_HREF = "/stars";

/** `/stars` and `/stars/`, which the spot bundle draws as the stars page. */
export function isStarsPath(pathname: string): boolean {
  return /^\/stars(\/|$)/.test(pathname);
}

/**
 * The riding place a spot path names, decoded, or null for `/spot` itself (the
 * index of every place) and for anything deeper than one segment.
 */
export function spotIdFromPath(pathname: string): string | null {
  const match = /^\/spot\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/**
 * The word on a spot page's address that opens its week at an hour, as if
 * the rider had put the pointer on it there: `?at=2026-09-14T13:00:00Z`.
 */
export const AT_PARAM = "at";

/**
 * The word that opens it on a day instead, as a shared day's link does:
 * `?day=2026-09-14`. A day the forecast no longer holds opens it on now.
 */
export const DAY_PARAM = "day";

/** The day an address names, YYYY-MM-DD, or null. */
export function dayFromSearch(search: string): string | null {
  const day = new URLSearchParams(search).get(DAY_PARAM);
  return day &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day))
    ? day
    : null;
}

export const spotDayHref = (id: string, day: string) =>
  `/spot/${encodeURIComponent(id)}?${DAY_PARAM}=${day}`;

const atQuery = (at: string | undefined) =>
  at ? `?${AT_PARAM}=${encodeURIComponent(at)}` : "";

/**
 * A riding place's own page, opened at the hour `at` (an ISO time) when one
 * is given. Absolute: it is a page load from the map.
 */
export const spotHref = (id: string, at?: string) =>
  `/spot/${encodeURIComponent(id)}${atQuery(at)}`;

/**
 * A point on the water's id, as its page's address writes it: "@" and its
 * latitude and longitude to four places (about ten metres), "@53.3412,-6.1520".
 * No riding place's id starts with "@" (scripts/import-owner-places.mjs makes
 * them of letters, figures and hyphens), so the two never meet.
 */
export const pointId = (lat: number, lon: number) =>
  `@${lat.toFixed(4)},${lon.toFixed(4)}`;

const POINT_ID = /^@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

/**
 * The point a spot page's id names ("@53.3412,-6.1520"), or null where it is
 * a riding place's id, or a point off the globe.
 */
export function pointFromId(id: string): { lat: number; lon: number } | null {
  const match = POINT_ID.exec(id);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/** Two places for a name: about a kilometre, which is what a reader needs. */
const degrees = (value: number, positive: string, negative: string) =>
  `${Math.abs(value).toFixed(2)}° ${value < 0 ? negative : positive}`;

/**
 * A point's name, in words, as its page and its head both title it:
 * "53.34° N, 6.15° W".
 */
export const pointName = (lat: number, lon: number) =>
  `${degrees(lat, "N", "S")}, ${degrees(lon, "E", "W")}`;

/**
 * The page of a point on the water, a tap on the chart that is not a riding
 * place: `/spot/@53.3412,-6.1520`, opened at the hour `at` when one is given.
 * The "@" and the comma are written as they are, which a path allows, so the
 * address reads as the place it is.
 */
export const pointHref = (lat: number, lon: number, at?: string) =>
  `/spot/${pointId(lat, lon)}${atQuery(at)}`;

/**
 * Every path with no file behind it that the entry point draws, as the SPA
 * fallback in public/_redirects lists them: each section with a bundle of its
 * own, the spot page, the stars, the information pages and the spot finder.
 */
export const APP_ROUTES: readonly string[] = [
  ...SITE_SECTIONS.map((section) => section.href).filter(
    (href) => href !== "/",
  ),
  "/riders",
  "/spot",
  STARS_HREF,
  ...INFO_PAGES.map((page) => page.href),
  OLD_FINDER_HREF,
  // In no menu: the way to it is from a rider's sessions.
  TRACK_HREF,
  "/event",
  "/activity",
  "/award",
  ACCOUNT_HREF,
  POINTS_HREF,
  // From the bell.
  NOTIFICATIONS_HREF,
  // Over the map, whatever it is loaded at.
  SETTINGS_HREF,
  HELP_HREF,
];
