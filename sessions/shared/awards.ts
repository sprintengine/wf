/**
 * The months and the years that are won. A period is its month, "2027-01", or
 * its year, "2027". Its winners are picked on the 3rd of the month after it, so
 * that a ride of its last day can still be added.
 */
export const FIRST_MONTH = "2027-01";
/** The day of the month after on which the winners are picked. */
const PICKED_ON = "03";

export const isYear = (period: string) => period.length === 4;
/** The year and the month a day is in. */
export const periodsOf = (day: string) => [day.slice(0, 4), day.slice(0, 7)];

const monthAfter = (month: string) => {
  const [year, n] = month.split("-").map(Number);
  return n === 12
    ? `${year + 1}-01`
    : `${year}-${String(n + 1).padStart(2, "0")}`;
};

/** A period's first day, and the day after its last. */
export const spanOf = (period: string) =>
  isYear(period)
    ? { from: `${period}-01-01`, before: `${Number(period) + 1}-01-01` }
    : { from: `${period}-01`, before: `${monthAfter(period)}-01` };

/** The last month whose winners can be picked by this day. */
export function lastPicked(today: string): string {
  const before = (month: string) => {
    const [year, nth] = month.split("-").map(Number);
    return nth === 1
      ? `${year - 1}-12`
      : `${year}-${String(nth - 1).padStart(2, "0")}`;
  };
  const last = before(today.slice(0, 7));
  return today.slice(8) >= PICKED_ON ? last : before(last);
}

/** The periods whose winners can be picked by this day, the earliest first. */
export function duePeriods(today: string, first = FIRST_MONTH): string[] {
  const due: string[] = [];
  for (
    let month = first;
    today >= `${monthAfter(month)}-${PICKED_ON}`;
    month = monthAfter(month)
  ) {
    due.push(month);
    if (month.endsWith("-12")) due.push(month.slice(0, 4));
  }
  return due;
}

/** A year is after the last of its months. */
const order = (period: string) => (isYear(period) ? `${period}-13` : period);
export const laterFirst = (a: string, b: string) =>
  order(a) < order(b) ? 1 : order(a) > order(b) ? -1 : 0;

const monthWords = new Intl.DateTimeFormat("en-IE", {
  month: "long",
  timeZone: "UTC",
});
const monthName = (period: string) =>
  monthWords.format(Date.parse(`${period}-01`));

/** "January 2027", or "2027". */
export const periodWords = (period: string) =>
  isYear(period) ? period : `${monthName(period)} ${period.slice(0, 4)}`;
/** "January", or "2027": of the one just gone, which needs no year. */
export const periodName = (period: string) =>
  isYear(period) ? period : monthName(period);
/** What the badge itself says: "JAN", or "2027". */
export const periodMark = (period: string) =>
  isYear(period) ? period : monthName(period).slice(0, 3).toUpperCase();
