/** Moments as a date-and-time field writes them, always on Irish clocks. */
import { clock, clockZone, dublinDate } from "../spot";

const HOUR = 3600_000;

/** "2026-12-31T13:30" */
export const fieldOf = (time: number) => `${dublinDate(time)}T${clock(time)}`;

/** The moment a field says, or null for one half filled in. */
export function timeOf(field: string): number | null {
  const utc = Date.parse(`${field}Z`);
  if (!Number.isFinite(utc)) return null;
  // Summer time is an hour ahead: right if it reads back as summer's.
  const summer = utc - HOUR;
  return clockZone(summer) === "IST" ? summer : utc;
}
