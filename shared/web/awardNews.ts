/**
 * Whether to ask if the rider has won something. The winners are picked once a
 * month (sessions/shared/awards.ts), so a device asks once a month too.
 */
import { FIRST_MONTH, lastPicked } from "../../sessions/shared/awards";
import type { FreshAwards } from "../../sessions/shared/types";

const KEY = "wingfoil:awards-asked";
const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

const mark = (userId: string, month: string) => `${userId} ${month}`;

/** The month to ask about, or null where this device has asked. */
export function awardsToAsk(userId: string, now = Date.now()): string | null {
  const month = lastPicked(dublinDay.format(now));
  try {
    if (localStorage.getItem(KEY) === mark(userId, month)) return null;
  } catch {
    // Nothing is kept here: it asks each time.
  }
  return month;
}

/** Asked, and answered: not again until the next month's are picked. */
export function awardsAsked(
  userId: string,
  month: string,
  { upTo }: Pick<FreshAwards, "upTo">,
): void {
  // On the 3rd itself the winners may be a few minutes away.
  if (month >= FIRST_MONTH && (upTo ?? "") < month) return;
  try {
    localStorage.setItem(KEY, mark(userId, month));
  } catch {
    // As above.
  }
}
