/**
 * Each page's own title and description, in the HTML Pages sends, so a search
 * engine and a link preview read "Dollymount wing foil forecast, Co. Dublin:
 * wind, tide & stars | wingfoil.ie" and not the map's head on every spot
 * page. The site is one index.html for every path (public/_redirects); the
 * worker (worker.ts) hands the paths named here that file with its head
 * rewritten, and a short document in the body (crawl.ts) for a crawler that
 * does not run JavaScript. Nothing in the app reads these tags, so the page
 * a reader sees is the same either way. The titles are site/shared/pageTitle.ts,
 * which the app sets again once it runs.
 */

import {
  INFO_PAGES,
  infoPageOf,
  isEventPath,
  isAwardPath,
  isSharedSessionPath,
  pointFromId,
  pointId,
  pointName,
  reportIdFromPath,
  spotIdFromPath,
  type InfoPageId,
} from "../../force5/src/siteNav.js";
import {
  brandFor,
  HOME_BRAND,
  spotsAtHome,
  type Brand,
} from "../../site/shared/brand.js";
import {
  MISSING_PAGE_TITLE,
  MISSING_SPOT_TITLE,
  aiTitle,
  forecastTitle,
  homeTitle,
  pointForecastTitle,
  spotForecastTitle,
  spotIndexTitle,
  starsTitle,
} from "../../site/shared/pageTitle.js";
import { countyName } from "../../site/shared/county.js";

/**
 * Where the site is, whichever host served it: staging points here too. Another
 * brand's page is written with this address and then put in its own
 * (document.ts, site/shared/brand.ts `inBrand`).
 */
export const SITE = HOME_BRAND.origin;

/** The share image every page names (public/og.png). */
export const SHARE_IMAGE = `${SITE}/og.png`;

/** As much of a riding place as its head and the crawlable list need. */
export interface HeadSpot {
  id: string;
  name: string;
  county?: string | null;
  lat?: number;
  lon?: number;
}

export interface PageHead {
  title: string;
  description: string;
  /** The page's address on the site. */
  url: string;
  /** The page search keeps it as, where that is another: a shared day's is its spot's. */
  canonical?: string;
  /**
   * Kept out of search: a point on the water's page, one of countless, is
   * for the rider who tapped it, not for an index. So is a spot no place has,
   * and the site's missing page.
   */
  noindex?: boolean;
  /** The picture a chat shows of it, whole: the site's own where it has none. */
  image?: string;
}

const homeDescription = (count: number, brand: Brand) =>
  `Hourly wing foil forecast for ${
    count > 0 ? `${count} spots` : "every spot"
  } in ${brand.place}: wind, waves, tide and a star rating for each hour.`;

const indexDescription = (count: number, brand: Brand) =>
  `${
    count > 0 ? `All ${count} wing foil spots` : "Every wing foil spot"
  } in ${brand.place}, by county, each with an hourly wind, tide and star rating.`;

/**
 * The map, the spot index, a spot, /stars, /ai and the information pages. /spot with nothing after
 * it is the list of every place. A trailing slash is the same page.
 */
export const isPagePath = (pathname: string) =>
  /^\/(?:|spot|stars|ai|privacy|terms|support)\/?$/.test(pathname) ||
  /^\/spot\/[^/]+\/?$/.test(pathname);

/**
 * /market and /community are the marketplace and the community when those
 * are switched on, and otherwise the map under another address. Either way
 * the file behind them is the map's HTML, so a crawler would file them as
 * copies of the home page. They stay the app (the script still runs) and
 * are kept out of search.
 */
export const isStubPath = (pathname: string) =>
  /^\/(?:market|community)(?:\/|$)/.test(pathname);

/**
 * An event's link, and one lost or found thing: sent with what a chat is told
 * of them, and kept out of search, since each is gone in a while.
 */
export const isSharedPath = (pathname: string) =>
  isEventPath(pathname) ||
  isAwardPath(pathname) ||
  isSharedSessionPath(pathname) ||
  reportIdFromPath(pathname) !== null;

/**
 * Whether `pathname` is the page of a riding place `spots` does not hold:
 * /spot/<id> for an id no place has, or one that does not decode. The app
 * says so on the page, with the places it might have meant; the address
 * answers 404 as any other with nothing behind it does, so a search engine
 * or a link checker does not keep it (#225). /spot, the list of every place,
 * is not one, and nor is any spot while the places are unknown (none read).
 */
export function isMissingSpot(
  pathname: string,
  spots: ReadonlyMap<string, HeadSpot>,
): boolean {
  const raw = /^\/spot\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (raw === undefined || !spots.size) return false;
  try {
    const id = decodeURIComponent(raw);
    // A point on the water (/spot/@53.3412,-6.1520) is a page of its own,
    // never a place gone missing. An id that does not decode is not a page.
    return !spots.has(id) && !pointFromId(id);
  } catch {
    return true;
  }
}

/** The head of a spot page with no place behind it, as the app titles it. */
export const MISSING_SPOT: PageHead = {
  title: MISSING_SPOT_TITLE,
  description: "We couldn't find this spot on wingfoil.ie.",
  url: `${SITE}/spot`,
  noindex: true,
};

/** The head of the site's missing page, which every unknown address gets. */
export const MISSING_PAGE: PageHead = {
  title: MISSING_PAGE_TITLE,
  description: "This address is not a page on wingfoil.ie.",
  url: SITE,
  noindex: true,
};

/**
 * The head for `pathname`, or null where the map's own (index.html) would
 * stand because the path is not one of these pages, or the places could not
 * be read and this path needs them. / and /spot are pages of their own.
 */
export function pageHead(
  pathname: string,
  spots: ReadonlyMap<string, HeadSpot>,
  brand: Brand = HOME_BRAND,
): PageHead | null {
  if (pathname === "/" || pathname === "") {
    return {
      title: homeTitle(spotsAtHome(spots.values(), brand), brand),
      description: homeDescription(spotsAtHome(spots.values(), brand), brand),
      url: `${SITE}/`,
    };
  }
  if (/^\/spot\/?$/.test(pathname)) {
    return {
      title: spotIndexTitle(spots.size, brandFor(spots.values(), brand)),
      description: indexDescription(
        spots.size,
        brandFor(spots.values(), brand),
      ),
      url: `${SITE}/spot`,
    };
  }
  const id = spotIdFromPath(pathname);
  if (id !== null) {
    const point = pointFromId(id);
    if (point) {
      const name = pointName(point.lat, point.lon);
      return {
        title: pointForecastTitle(name),
        description: `Hour-by-hour wind and waves on the open water at ${name}, near the closest spot.`,
        url: `${SITE}/spot/${pointId(point.lat, point.lon)}`,
        noindex: true,
      };
    }
    const spot = spots.get(id);
    if (!spot) return null;
    const where = spot.county ? `, ${countyName(spot.county)}` : "";
    return {
      title: spotForecastTitle(spot.name, spot.county),
      description: `Hourly wing foil forecast for ${spot.name}${where}: wind, gusts, tide and a star rating for each hour.`,
      url: `${SITE}/spot/${encodeURIComponent(spot.id)}`,
    };
  }
  if (/^\/stars\/?$/.test(pathname))
    return {
      title: starsTitle(brand),
      description:
        "See how wingfoil.ie rates the wind and the waves for wing foiling, from 1 to 5 stars. Every wind, gust and wave in colour.",
      url: `${SITE}/stars`,
    };
  const info = /^\/[a-z]+\/?$/.test(pathname) ? infoPageOf(pathname) : null;
  if (info) {
    const page = INFO_PAGES.find((p) => p.id === info)!;
    return {
      title: forecastTitle(page.title),
      description: INFO_DESCRIPTION[info],
      url: `${SITE}${page.href}`,
    };
  }
  if (/^\/ai\/?$/.test(pathname))
    return {
      title: aiTitle(brand),
      description: `Add the ${brand.placeTitle} wing foil forecast to an AI assistant and ask where and when the wind, tide and stars line up.`,
      url: `${SITE}/ai`,
    };
  return null;
}

/**
 * The head a stub keeps: the map's own, so a section that is switched off
 * (and sent on to the map) is not titled as a missing page, with the address
 * of the map as its canonical.
 */
export function stubHead(
  spots: ReadonlyMap<string, HeadSpot>,
  brand: Brand = HOME_BRAND,
): PageHead {
  return { ...pageHead("/", spots, brand)!, noindex: true };
}

/** What each information page is, for a search engine and a link preview. */
const INFO_DESCRIPTION: Record<InfoPageId, string> = {
  privacy:
    "What wingfoil.ie keeps about you, which is very little: your settings stay on your device, and there are no adverts.",
  terms:
    "The terms for using wingfoil.ie and its forecast, including in your AI app. The forecast is a guide: you judge the conditions yourself.",
  support:
    "How to get help with wingfoil.ie, report a problem, or add the forecast to your AI app.",
};

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * index.html with `head` in place of the map's: its title, and each meta and
 * link that says the page's title, description or address. Tags it does not
 * have are left absent, not added: index.html is the one place they are said.
 */
export function withHead(html: string, head: PageHead): string {
  const title = escape(head.title);
  const description = escape(head.description);
  const url = escape(head.url);
  const content =
    (attr: "name" | "property", key: string, value: string) => (out: string) =>
      out.replace(
        new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`),
        // A function: a "$" in a name somebody wrote is only a "$".
        (_, before: string, after: string) => before + value + after,
      );
  const steps = [
    (out: string) =>
      out.replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`),
    content("name", "description", description),
    content("property", "og:title", title),
    content("property", "og:description", description),
    content("property", "og:url", url),
    content("name", "twitter:title", title),
    content("name", "twitter:description", description),
    ...(head.image
      ? [
          content("property", "og:image", escape(head.image)),
          content("property", "og:image:alt", title),
          content("name", "twitter:image", escape(head.image)),
        ]
      : []),
    (out: string) =>
      out.replace(
        /(<link\s+rel="canonical"\s+href=")[^"]*(")/,
        (_, before: string, after: string) =>
          before + escape(head.canonical ?? head.url) + after,
      ),
  ];
  return steps.reduce((out, step) => step(out), html);
}
