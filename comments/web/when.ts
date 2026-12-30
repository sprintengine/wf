import { HOUR, dublinDate } from "../../spot/web/spot";

const TIME = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DAY = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  day: "numeric",
  month: "long",
});
const DAY_OF_YEAR = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** When a comment was left, on Irish days: "Today, 14:05", "Yesterday, 09:30", "12 June", "3 May 2025". */
export function commentWhen(at: number, now: number): string {
  const day = dublinDate(at);
  const today = dublinDate(now);
  if (day === today) return `Today, ${TIME.format(at)}`;
  // Noon today less a day is yesterday, whatever the clocks did in between.
  const noon = Date.parse(`${today}T12:00:00Z`);
  if (day === dublinDate(noon - 24 * HOUR))
    return `Yesterday, ${TIME.format(at)}`;
  return (day.slice(0, 4) === today.slice(0, 4) ? DAY : DAY_OF_YEAR).format(at);
}
