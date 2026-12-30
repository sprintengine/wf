/**
 * How fast one member can write to the marketplace. The buckets are the
 * community's (community/api/limits.ts), kept in this process. Reports and
 * contact details are counted by the day, from their tables, so a restart does
 * not forget them (LIMITS.reportsPerDay, LIMITS.contactsPerDay).
 */
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../../community/api/limits.js";

const HOUR = 60 * 60 * 1000;

export type MarketAction = "listing" | "upload" | "review";
export type MarketLimiter = LimiterOf<MarketAction>;

export const MARKET_RATES: Record<MarketAction, readonly Rate[]> = {
  listing: [{ max: 25, perMs: HOUR }],
  // Every photo of every listing a seller may have live, and some to spare.
  upload: [{ max: 200, perMs: HOUR }],
  review: [{ max: 20, perMs: HOUR }],
};

export const createMarketLimiter = (now?: () => Date): MarketLimiter =>
  createLimiter(now, MARKET_RATES);
