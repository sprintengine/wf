/**
 * What a chat shows of a link to the site: the title, the line under it and
 * the picture of a spot, a day at one, an event, or something lost or found.
 * The Pages worker (mcp/pages/worker.ts) and the preview server
 * (vite.config.ts) both answer from here.
 *
 * A spot's are the forecast as anyone sees it, in knots and rated on the
 * site's own stars: a link has no settings. An event's and a report's are read
 * from the API with nobody signed in, so what a finder keeps back is never in
 * them.
 */
import { EVENT_KIND_NAMES, type MapEvent } from "../../events/shared/types.js";
import {
  dayFromSearch,
  eventHref,
  eventIdFromPath,
  lostFoundHref,
  reportIdFromPath,
  spotDayHref,
  spotIdFromPath,
} from "../../force5/src/siteNav.js";
import { DEFAULT_RIDER } from "../../force5/src/stars.js";
import { shoreFacing } from "../../force5/src/shoreFacing.js";
import { reportTitle, type Report } from "../../lostfound/shared/types.js";
import {
  loadSpots,
  spotForecast,
  type RidingSpot,
  type SpotForecast,
} from "../../mcp/api/forecast.js";
import type { ForecastSource } from "../../mcp/api/httpSource.js";
import { SITE } from "../../mcp/pages/head.js";
import { forecastTitle } from "../../site/shared/pageTitle.js";
import { reportDays } from "../../spot/web/lostfound/days.js";
import { dayCard, dayParts } from "../../spot/web/report/report.js";
import {
  FORECAST_DAYS,
  HOUR,
  compass,
  dayNames,
  dublinDate,
  dublinHour,
  dublinMidnight,
  forecastDays,
  groupDays,
  spotRows,
} from "../../spot/web/spot.js";
import type { Canvas } from "../shared/canvas.js";
import {
  eventPicture,
  lostFoundPicture,
  spotPicture,
} from "../shared/links.js";
import {
  drawDay,
  drawWeek,
  drawWords,
  type DayPicture,
} from "../shared/pictures.js";

export interface ShareDeps {
  source: ForecastSource;
  /** Where the API answers, or null where the site has none. */
  api: string | null;
  /** The spots, where they are already read. */
  spots?: ReadonlyMap<string, RidingSpot>;
  now?: () => number;
  fetch?: typeof fetch;
}

/** What a page's head says of it, its addresses whole. */
export interface ShareHead {
  title: string;
  description: string;
  url: string;
  image: string;
}

/** How long a picture is kept: the forecast in it moves on. */
const PICTURE_CACHE = "public, max-age=900";
/** A chat that waits longer than this shows no preview at all. */
const API_WAIT_MS = 2500;

async function read<T>(deps: ShareDeps, path: string): Promise<T | null> {
  if (!deps.api) return null;
  try {
    const res = await (deps.fetch ?? fetch)(new URL(path, deps.api).href, {
      signal: AbortSignal.timeout(API_WAIT_MS),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
const readEvent = (deps: ShareDeps, id: string) =>
  read<MapEvent>(deps, `/api/events/${id}`);
const readReport = (deps: ShareDeps, id: string) =>
  read<Report>(deps, `/api/lost-found/${id}`);

/** "Saturday 13 June", with the year when it is not this one. */
const dayWords = (day: string, now: number) =>
  dayNames(day, now).full +
  (day.slice(0, 4) === dublinDate(now).slice(0, 4)
    ? ""
    : ` ${day.slice(0, 4)}`);

/** One line of a text somebody wrote, no longer than a preview shows. */
function oneLine(text: string, most = 160): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= most) return line;
  return `${line.slice(0, most).replace(/\s+\S*$/, "")}…`;
}

const spotOf = async ({ spots, source }: ShareDeps, id: string) =>
  spots?.get(id) ??
  (spots ? null : (await loadSpots(source)).find((s) => s.id === id));

// ---- a spot, and a day at one ------------------------------------------------

/** The spot's days as its page shows them, `days` of them from `first`. */
async function daysOf(
  deps: ShareDeps,
  spot: RidingSpot,
  now: number,
  first: string,
  days: number,
) {
  const from = dublinMidnight(first);
  const forecast = await spotForecast(
    deps.source,
    spot,
    // An hour over, for the day the clocks go back.
    { from, to: from + (days * 24 + 1) * HOUR, stepHours: 1 },
    { now },
  );
  const rows = spotRows(
    forecast.hours,
    now,
    shoreFacing(spot.id),
    DEFAULT_RIDER,
  );
  return { forecast, days: forecastDays(groupDays(rows)).slice(0, days) };
}

/** The day of a forecast as its picture draws it, or null with no wind in its light. */
function dayPicture(
  spot: RidingSpot,
  {
    forecast,
    days,
  }: { forecast: SpotForecast; days: ReturnType<typeof groupDays> },
  date: string,
  now: number,
): DayPicture | null {
  const day = days.find((d) => d.date === date);
  if (!day || day.windMin === null || day.windMax === null) return null;
  const hours = forecast.hours.flatMap((hour) => {
    const time = Date.parse(hour.time);
    return hour.daylight && hour.wind && dublinDate(time) === date
      ? [
          {
            hour: dublinHour(time),
            kn: hour.wind.wind_kn,
            gust: hour.wind.gust_kn,
          },
        ]
      : [];
  });
  return {
    name: spot.name,
    day: dayWords(date, now),
    hours,
    lo: Math.round(day.windMin),
    hi: Math.round(day.windMax),
    gust: day.gustMax === null ? null : Math.round(day.gustMax),
    from:
      day.direction === null
        ? null
        : { degrees: day.direction, name: compass(day.direction) },
    // A day whose stars a warning or a bathing notice took is not rated.
    stars: day.rows.some((row) => row.rating)
      ? dayCard(day, now, dublinMidnight(date)).best
      : null,
  };
}

async function readDay(
  deps: ShareDeps,
  spot: RidingSpot,
  date: string,
  now: number,
) {
  // A day gone, or past any forecast, is not looked for.
  if (date < dublinDate(now) || dublinMidnight(date) > now + 16 * 24 * HOUR)
    return null;
  try {
    return dayPicture(spot, await daysOf(deps, spot, now, date, 1), date, now);
  } catch {
    return null;
  }
}

const range = ({ lo, hi }: Pick<DayPicture, "lo" | "hi">) =>
  lo === hi ? `${hi} kn` : `${lo} to ${hi} kn`;

const daySaid = (day: DayPicture) =>
  [
    `Wind ${range(day)}${day.from ? ` ${day.from.name}` : ""}`,
    ...(day.gust === null ? [] : [`gusts ${day.gust} kn`]),
    ...(day.stars ? [`${day.stars} of 5 stars at best`] : []),
  ].join(", ");

async function weekPicture(deps: ShareDeps, spot: RidingSpot, now: number) {
  let days: ReturnType<typeof groupDays> = [];
  try {
    ({ days } = await daysOf(deps, spot, now, dublinDate(now), FORECAST_DAYS));
  } catch {
    // Its name alone: a preview is no place to say that the forecast failed.
  }
  return drawWeek({
    name: spot.name,
    county: spot.county || null,
    days: days.flatMap((day) => {
      const card = dayCard(day, now, dublinMidnight(day.date));
      return card.lo === null || card.hi === null
        ? []
        : [
            {
              label: dayNames(day.date, now).short,
              day: card.day,
              lo: card.lo,
              hi: card.hi,
              stars: day.rows.some((row) => row.rating) ? card.best : null,
              parts: dayParts(card.spark),
            },
          ];
    }),
  });
}

// ---- what a link says --------------------------------------------------------

/**
 * What to say of the page at `url`, its picture on the site that was asked.
 * Never fails: a page is sent with its own head sooner than not at all.
 */
export async function shareHead(
  url: URL,
  deps: ShareDeps,
): Promise<Partial<ShareHead> | null> {
  const head = await headOf(url, deps).catch(() => null);
  return (
    head && {
      ...head,
      ...(head.url ? { url: new URL(head.url, SITE).href } : {}),
      ...(head.image ? { image: new URL(head.image, url.origin).href } : {}),
    }
  );
}

/**
 * What to say of the page at `url`, or null where its own head stands: it is
 * not one of these, or there is nothing there any more. A spot with no day
 * keeps its words and is given its picture.
 */
async function headOf(
  url: URL,
  deps: ShareDeps,
): Promise<Partial<ShareHead> | null> {
  const now = (deps.now ?? Date.now)();
  const eventId = eventIdFromPath(url.pathname);
  if (eventId) {
    const event = await readEvent(deps, eventId);
    if (!event) return null;
    const at = `${dayWords(event.day, now)}, ${event.from} to ${event.to}, ${event.spotName}`;
    return {
      title: event.title,
      description: event.details ? `${at}. ${oneLine(event.details)}` : at,
      url: eventHref(eventId),
      image: event.photoUrl ?? eventPicture(eventId),
    };
  }
  const reportId = reportIdFromPath(url.pathname);
  if (reportId) {
    const report = await readReport(deps, reportId);
    if (!report) return null;
    const at = `${report.spotName}, ${reportDays(report, dublinDate(now))}`;
    return {
      title: `${reportTitle(report)} at ${report.spotName}`,
      description: report.details ? `${at}. ${oneLine(report.details)}` : at,
      url: lostFoundHref(reportId),
      image: report.photoUrl ?? lostFoundPicture(reportId),
    };
  }
  const id = spotIdFromPath(url.pathname);
  if (id === null) return null;
  const date = dayFromSearch(url.search);
  const spot = await spotOf(deps, id);
  if (!spot) return null;
  const day = date && (await readDay(deps, spot, date, now));
  return day
    ? {
        title: forecastTitle(`${spot.name}, ${day.day}`),
        description: `${daySaid(day)}. The wind, waves and tide for each hour.`,
        url: spotDayHref(id, date),
        image: spotPicture(id, date),
      }
    : { image: spotPicture(id) };
}

const PICTURE_PATH = /^\/share\/(spot|event|lost-found)\/([^/]+)\.png$/;

export const isPicturePath = (pathname: string) => PICTURE_PATH.test(pathname);

/** The picture at `url` as it is sent: a PNG, or a 404. */
export async function pictureResponse(
  url: URL,
  deps: ShareDeps,
): Promise<Response> {
  const picture = await sharePicture(url, deps);
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(await picture.png(), {
    headers: { "Content-Type": "image/png", "Cache-Control": PICTURE_CACHE },
  });
}

/** The picture at `url`, or null where there is none. */
export async function sharePicture(
  url: URL,
  deps: ShareDeps,
): Promise<Canvas | null> {
  const [, kind, raw] = PICTURE_PATH.exec(url.pathname) ?? [];
  if (!kind) return null;
  const now = (deps.now ?? Date.now)();
  if (kind === "spot") {
    let id: string;
    try {
      id = decodeURIComponent(raw);
    } catch {
      return null;
    }
    const spot = await spotOf(deps, id);
    if (!spot) return null;
    const date = dayFromSearch(url.search);
    const day = date && (await readDay(deps, spot, date, now));
    return day ? drawDay(day) : weekPicture(deps, spot, now);
  }
  if (!/^[0-9a-z]+$/.test(raw)) return null;
  if (kind === "event") {
    const event = await readEvent(deps, raw);
    return (
      event &&
      drawWords({
        over: event.kind === "other" ? "" : EVENT_KIND_NAMES[event.kind],
        title: event.title,
        lines: [
          `${dayWords(event.day, now)}, ${event.from} to ${event.to}`,
          event.by ? `${event.spotName}, by ${event.by}` : event.spotName,
        ],
      })
    );
  }
  const report = await readReport(deps, raw);
  return (
    report &&
    drawWords({
      over: "Lost and found",
      title: reportTitle(report),
      lines: [report.spotName, reportDays(report, dublinDate(now))],
    })
  );
}
