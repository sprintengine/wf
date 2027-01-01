/**
 * Every section's schema, in the order they are applied: `users` comes first,
 * because the others point at it, and comments and
 * points after those they point at.
 */
import { ALERTS_SCHEMA } from "../../../alerts/api/schema.js";
import { COMMENTS_SCHEMA } from "../../../comments/api/schema.js";
import { COMMUNITY_SCHEMA } from "../../../community/api/schema.js";
import { COMPANION_SCHEMA } from "../../../companion/api/schema.js";
import { EVENTS_SCHEMA } from "../../../events/api/schema.js";
import { FRIENDS_SCHEMA } from "../../../friends/api/schema.js";
import { LOST_FOUND_SCHEMA } from "../../../lostfound/api/schema.js";
import { NOTIFICATIONS_SCHEMA } from "../../../notifications/api/schema.js";
import { POINTS_SCHEMA } from "../../../points/api/schema.js";
import { SESSIONS_SCHEMA } from "../../../sessions/api/schema.js";
import { SITE_SCHEMA } from "../../../site/api/schema.js";
import { VIDEOS_SCHEMA } from "../../../videos/api/schema.js";
import type { Migration } from "./db.js";
import { MARKET_SCHEMA } from "./market-schema.js";

export const SCHEMA: readonly Migration[] = [
  ...SITE_SCHEMA,
  ...MARKET_SCHEMA,
  ...COMMUNITY_SCHEMA,
  ...COMPANION_SCHEMA,
  ...ALERTS_SCHEMA,
  ...LOST_FOUND_SCHEMA,
  ...EVENTS_SCHEMA,
  ...SESSIONS_SCHEMA,
  ...VIDEOS_SCHEMA,
  ...COMMENTS_SCHEMA,
  ...POINTS_SCHEMA,
  ...FRIENDS_SCHEMA,
  ...NOTIFICATIONS_SCHEMA,
];
