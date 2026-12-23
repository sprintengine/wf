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
 */
import * as searchPagesCopy from "../../copy/searchPages.js";
import { say } from "../../copy/fill.js";
export const pageTitle = (title: string, section: string) =>
  say(searchPagesCopy.titleWingfoilIeSection, { title, section });

/** A forecast page's title: the subject, then the site. */
export const forecastTitle = (lead: string) =>
  say(searchPagesCopy.leadWingfoilIe, { lead });

export const homeTitle = (count: number) =>
  forecastTitle(
    count > 0
      ? say(searchPagesCopy.wingFoilForecastIrelandCountSpots, { count })
      : searchPagesCopy.wingFoilForecastIrelandSpotsRated,
  );

export const spotIndexTitle = (count: number) =>
  forecastTitle(
    count > 0
      ? say(searchPagesCopy.wingFoilSpotsInIrelandCount, { count })
      : searchPagesCopy.wingFoilSpotsInIrelandBy,
  );

/** A riding place: "Dollymount wing foil forecast, Co. Dublin: wind, tide & stars". */
export const spotForecastTitle = (name: string, county?: string | null) =>
  forecastTitle(
    say(searchPagesCopy.nameWingFoilForecastCountyWind, {
      name,
      county: county ? say(searchPagesCopy.coCounty, { county }) : "",
    }),
  );

/** A point on the water, which is kept out of search. */
export const pointForecastTitle = (name: string) =>
  forecastTitle(say(searchPagesCopy.nameWingFoilForecastWindAnd, { name }));

export const STARS_TITLE = forecastTitle(
  searchPagesCopy.howTheStarsWorkWingFoil,
);

export const AI_TITLE = forecastTitle(
  searchPagesCopy.irelandWingFoilForecastForAn,
);

export const MISSING_SPOT_TITLE = forecastTitle(searchPagesCopy.spotNotFound);

export const MISSING_PAGE_TITLE = forecastTitle(searchPagesCopy.pageNotFound);
