/**
 * Points, mounted at /api/points by market/api's createApp, which gives the
 * subtree its CORS, optionalAuth and errors. Upvotes are with the comments
 * (comments/api/router.ts), and what a video earns with the videos.
 *
 *   GET  /me       the rider's own points, and what they are for
 *   POST /ratings  how the conditions were at a spot
 */
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES } from "../../alerts/api/forecast.js";
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import type { ForecastSource } from "../../mcp/api/source.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import { filmedHour } from "../../videos/api/forecast.js";
import {
  RATE_BACK_HOURS,
  WATERS,
  WINDS,
  WORTH,
  type Rated,
} from "../shared/types.js";
import type { PointsRepo } from "./repo.js";

export interface PointsDeps {
  repo: PointsRepo;
  people: People;
  forecast?: ForecastSource;
  limiter?: LimiterOf<"rating">;
  now?: () => Date;
}

const HOUR = 3600_000;
export const POINTS_RATES: Record<"rating", readonly Rate[]> = {
  rating: [{ max: 10, perMs: 24 * HOUR }],
};

const ratingSchema = z.object({
  spotId: z.string().refine((id) => PLACES.has(id), "Choose a spot"),
  at: z.iso.datetime("Say when you were there"),
  stars: z.number().int().min(1, "Choose the stars").max(5),
  wind: z.enum(WINDS).nullable(),
  water: z.enum(WATERS).nullable(),
});

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

type Env = { Variables: AuthVariables };

export function createPointsRouter({
  repo,
  people,
  forecast,
  limiter = createLimiter(undefined, POINTS_RATES),
  now = () => new Date(),
}: PointsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  r.get("/me", requireAuth, async (c) => {
    c.header("Cache-Control", "private, no-store");
    return c.json(await repo.contributions(c.var.userId!));
  });

  r.post(
    "/ratings",
    requireAuth,
    bodyLimit({ maxSize: 16 * 1024 }),
    async (c) => {
      const userId = c.var.userId!;
      const { at, ...input } = ratingSchema.parse(
        await c.req.json().catch(() => null),
      );
      const hour = new Date(Math.floor(Date.parse(at) / HOUR) * HOUR);
      const back = now().getTime() - hour.getTime();
      if (back < 0) fail(400, "invalid", "That time has not come yet.");
      if (back > RATE_BACK_HOURS * HOUR)
        fail(400, "invalid", "That was too long ago to rate.");
      limiter.take(userId, "rating");
      await ensureUser(people, userId);
      const first = await repo.rate({
        ...input,
        userId,
        hour,
        day: dublinDay.format(hour),
        forecast: forecast
          ? await filmedHour(forecast, input.spotId, hour, now()).catch(
              (err: unknown) => {
                console.error(`points: no forecast for ${input.spotId}`, err);
                return null;
              },
            )
          : null,
      });
      const { points } = await repo.contributions(userId);
      return c.json({
        earned: first ? WORTH.rating : 0,
        points,
      } satisfies Rated);
    },
  );

  return r;
}
