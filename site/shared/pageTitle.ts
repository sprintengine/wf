/**
 * `Sell your gear — wingfoil.ie Market`: the page, then the site and section.
 * The marketplace and the community keep this shape.
 *
 * The forecast pages (the map, the spot index, a riding place, the stars and
 * the AI page) lead with the words a search is made of and end with the site,
 * `Wing foil forecast Ireland: 149 spots rated hourly | wingfoil.ie`. The
 * Pages worker writes that same string into the HTML it sends
 * (mcp/pages/head.ts), and the page sets it again once it runs, so the two
 * never disagree.
 *
 * Each title names the brand (site/shared/brand.ts): the page's own in the app,
 * the request's in the worker, which passes it.
 */
import { BRAND, type Brand } from "./brand.js";
import { countyName } from "./county.js";

export const pageTitle = (title: string, section: string, brand = BRAND) =>
  `${title} — ${brand.name} ${section}`;

/** A forecast page's title: the subject, then the site. */
export const forecastTitle = (lead: string, brand: Brand = BRAND) =>
  `${lead} | ${brand.name}`;

export const homeTitle = (count: number, brand: Brand = BRAND) =>
  forecastTitle(
    `Wing foil forecast ${brand.placeTitle}: ${count > 0 ? `${count} ` : ""}spots rated hourly`,
    brand,
  );

export const spotIndexTitle = (count: number, brand: Brand = BRAND) =>
  forecastTitle(
    `Wing foil spots in ${brand.place}${count > 0 ? `: ${count} places` : ""} by county`,
    brand,
  );

/** A riding place: "Dollymount wing foil forecast, Co. Dublin: wind, tide & stars". */
export const spotForecastTitle = (
  name: string,
  county?: string | null,
  brand: Brand = BRAND,
) =>
  forecastTitle(
    `${name} wing foil forecast${county ? `, ${countyName(county)}` : ""}: wind, tide & stars`,
    brand,
  );

/** A point on the water, which is kept out of search. */
export const pointForecastTitle = (name: string, brand: Brand = BRAND) =>
  forecastTitle(`${name} wing foil forecast: wind and waves`, brand);

export const starsTitle = (brand: Brand = BRAND) =>
  forecastTitle(
    `Our model, explained: wing foil ratings for ${brand.place}`,
    brand,
  );

export const aiTitle = (brand: Brand = BRAND) =>
  forecastTitle(
    `${brand.placeTitle} wing foil forecast for an AI assistant`,
    brand,
  );

export const STARS_TITLE = starsTitle();

export const AI_TITLE = aiTitle();

export const TRACK_TITLE = forecastTitle("Your activity on the chart");

export const DASHBOARD_TITLE = forecastTitle("Your activities");

export const FRIENDS_TITLE = forecastTitle("Friends");

export const NOTIFICATIONS_TITLE = forecastTitle("Notifications");

export const ACCOUNT_TITLE = forecastTitle("Your account");

export const YOUR_EVENTS_TITLE = forecastTitle("Your events");

export const HELP_TITLE = forecastTitle("Help");

export const SETTINGS_TITLE = forecastTitle("Settings");

export const LEADERBOARDS_TITLE = forecastTitle("Leaderboards");

export const riderTitle = (name: string) =>
  forecastTitle(`${name}’s wing foil activities`);

export const LOST_FOUND_TITLE = forecastTitle("Lost and found wing foil gear");

export const CONTRIBUTIONS_TITLE = forecastTitle("Your contributions");

export const ADD_WEBCAM_TITLE = forecastTitle("Add a webcam");

export const POINTS_TITLE = forecastTitle("How points work");

export const MISSING_SPOT_TITLE = forecastTitle("Spot not found");

export const MISSING_PAGE_TITLE = forecastTitle("Page not found");
