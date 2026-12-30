/** The days in a report, in words: "7 June", "6 to 8 June", "30 May to 2 June", with the year when it is not this one. */
import type { Report } from "../../../lostfound/shared/types.js";

const day = (iso: string, year: boolean) =>
  new Intl.DateTimeFormat("en-IE", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...(year ? { year: "numeric" as const } : {}),
  }).format(Date.parse(`${iso}T12:00:00Z`));

export function reportDays(
  { from, to }: Pick<Report, "from" | "to">,
  today: string,
): string {
  const year = to.slice(0, 4) !== today.slice(0, 4);
  if (from === to) return day(to, year);
  const start =
    from.slice(0, 7) === to.slice(0, 7)
      ? String(Number(from.slice(8)))
      : day(from, from.slice(0, 4) !== to.slice(0, 4));
  return `${start} to ${day(to, year)}`;
}
