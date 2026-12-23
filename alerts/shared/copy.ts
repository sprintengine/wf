/**
 * The words of an alert, in the site's voice: figures first, terse, no
 * exclamation marks. Used by the API for the notifications and by the app for
 * its previews and summaries, so the two read the same.
 *
 *   Brandon Bay ★★★★ Sat 14:00–17:00
 *   WSW 18–22 kn, gusts 26. Your 5.0 m wing.
 */
import { compass } from "../../mcp/api/forecast.js";
import { WEEKDAYS, type AlertMatch, type AlertRule, type Weekday } from "./protocol.js";
import { hourLabel, WEEKDAY_SHORT, windowLabel } from "./time.js";
import * as alertsCopy from "../../copy/alerts.js";
import { say } from "../../copy/fill.js";

export const stars = (n: number) => "★".repeat(Math.max(0, Math.min(5, Math.round(n))));

const range = ([low, high]: readonly [number, number]) =>
  low === high ? `${low}` : `${low}–${high}`;

/** "Sat 14:00–17:00" */
export const matchWindow = (m: Pick<AlertMatch, "start" | "end">) =>
  windowLabel(Date.parse(m.start), Date.parse(m.end));

/** "WSW 18–22 kn, gusts 26. Your 5.0 m wing." */
export function matchFigures(m: AlertMatch): string {
  const wind = `${m.from === null ? "" : `${compass(m.from)} `}${range(m.windKn)} kn`;
  const gust = m.gustKn !== null && m.gustKn > m.windKn[1] ? say(alertsCopy.gustsGustKn, { gustKn: m.gustKn }) : "";
  const wing =
    m.wing === null ? "" : say(alertsCopy.yourOrAboutMetresMWing, { yourOrAbout: m.ownWing ? alertsCopy.your : alertsCopy.aboutA, metres: m.wing.toFixed(1) });
  return `${wind}${gust}.${wing}`;
}

export interface Copy {
  title: string;
  body: string;
}

/** A window found. */
export function newCopy(m: AlertMatch, spotName: string): Copy {
  return {
    title: `${spotName} ${stars(m.stars)} ${matchWindow(m)}`,
    body: matchFigures(m),
  };
}

/** A window told before that has moved or changed its stars. */
export function updateCopy(
  m: AlertMatch,
  spotName: string,
  told: { start: string; end: string; stars: number },
): Copy {
  const was =
    told.stars !== m.stars
      ? say(alertsCopy.wasStars, { stars: stars(told.stars) })
      : say(alertsCopy.wasTold, { told: matchWindow(told) });
  return {
    title: `${spotName} ${stars(m.stars)} ${matchWindow(m)}`,
    body: say(alertsCopy.updateWasM, { was, m: matchFigures(m) }),
  };
}

/** A window told before that is no longer forecast. */
export function calledOffCopy(
  told: { start: string; end: string; stars: number },
  spotName: string,
  rule: Pick<AlertRule, "minStars">,
): Copy {
  return {
    title: say(alertsCopy.offSpotNameTold, { spotName, told: matchWindow(told) }),
    body: say(alertsCopy.theForecastHasChangedItIs, { minStars: stars(rule.minStars) }),
  };
}

/** Several windows at once, for one device: one notification, not a stack. */
export function digestCopy(lines: readonly { spotName: string; match: AlertMatch }[]): Copy {
  const least = Math.min(...lines.map((l) => l.match.stars));
  const shown = lines.slice(0, 4).map((l) => `${l.spotName} ${matchWindow(l.match)}`);
  const more = lines.length > shown.length ? say(alertsCopy.andCountMore, { count: lines.length - shown.length }) : "";
  return {
    title: say(alertsCopy.starsAtCountSpots, { stars: stars(least), count: lines.length }),
    body: `${shown.join(" · ")}${more}.`,
  };
}

/** The note the release pipeline asks for. */
export function appUpdateCopy(
  version: string,
  platform: "ios" | "android",
  over: { title?: string; body?: string } = {},
): Copy {
  return {
    title: over.title ?? say(alertsCopy.wingfoilVersion, { version }),
    body:
      over.body ??
      say(alertsCopy.aNewVersionIsOutUpdate, { appStore: platform === "ios" ? "the App Store" : "Google Play" }),
  };
}

/* ---- the app's summaries ---- */

const WEEKENDS: readonly Weekday[] = ["sat", "sun"];
const WEEKDAYS_ONLY: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri"];
const same = (a: readonly Weekday[], b: readonly Weekday[]) =>
  a.length === b.length && b.every((d) => a.includes(d));

/** "Every day", "Weekends", "Weekdays" or "Mon, Wed, Sat". */
export function daysSummary(days: readonly Weekday[]): string {
  if (same(days, WEEKDAYS)) return alertsCopy.everyDay;
  if (same(days, WEEKENDS)) return alertsCopy.weekends;
  if (same(days, WEEKDAYS_ONLY)) return alertsCopy.weekdays;
  if (!days.length) return alertsCopy.noDays;
  return WEEKDAYS.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_SHORT[d])
    .join(", ");
}

/** "09:00–18:00", or "Daylight" for the whole day (night is never rated). */
export const hoursSummary = (fromHour: number, toHour: number) =>
  fromHour <= 0 && toHour >= 24 ? alertsCopy.daylight : `${hourLabel(fromHour)}–${hourLabel(toHour)}`;

/** "Weekends · 09:00–18:00 · 2 h or more" */
export const ruleSummary = (rule: Pick<AlertRule, "days" | "fromHour" | "toHour" | "minHours">) =>
  say(alertsCopy.daysFromHourMinHoursHOrMore, { days: daysSummary(rule.days), fromHour: hoursSummary(rule.fromHour, rule.toHour), minHours: rule.minHours });
