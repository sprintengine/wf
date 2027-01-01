/**
 * Points, counted from what earns them each time they are asked for: nothing
 * keeps a total, so a comment that is deleted takes its points with it.
 */
import { placeName } from "../../alerts/api/forecast.js";
import type { Db } from "../../market/api/src/db.js";
import type { FilmedHour } from "../../videos/api/forecast.js";
import {
  COMMENTS_A_DAY,
  videoPoints,
  WORTH,
  type Contributions,
  type RatingInput,
  type VideoVerdict,
} from "../shared/types.js";

export interface NewRating extends Omit<RatingInput, "at"> {
  userId: string;
  day: string;
  hour: Date;
  forecast: FilmedHour | null;
}

export interface PointsRepo {
  /** Every rider asked for, by id. */
  totals(userIds: readonly string[]): Promise<Map<string, number>>;
  contributions(userId: string): Promise<Contributions>;
  /** The rider must already have a row in `users`. True when it is the day's first there. */
  rate(rating: NewRating): Promise<boolean>;
  /** Their account is being deleted. */
  forget(userId: string): Promise<void>;
}

export function sqlitePointsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): PointsRepo {
  const count = async (userId: string): Promise<Contributions> => {
    const [counted] = await sql<
      {
        comments: number;
        upvotes: number;
        activities: number;
        ratings: number;
        rated_days: number;
      }[]
    >`
      select
        (select coalesce(sum(min(n, ${COMMENTS_A_DAY})), 0) from (
          select count(*) as n from comments
          where author_id = ${userId} and status = 'visible'
          group by substr(created_at, 1, 10))) as comments,
        (select count(*) from comment_upvotes u
          join comments c on c.id = u.comment_id
          where c.author_id = ${userId} and c.status = 'visible') as upvotes,
        (select count(distinct substr(created_at, 1, 10)) from saved_sessions
          where user_id = ${userId}) as activities,
        (select count(*) from ratings where user_id = ${userId}) as ratings,
        (select count(distinct day) from ratings
          where user_id = ${userId}) as rated_days`;
    const videos = await sql<
      { spot_id: string; verdict: VideoVerdict | null }[]
    >`
      select spot_id, verdict from videos where author_id = ${userId}
      order by created_at desc, id desc`;
    const comments =
      counted.comments * WORTH.comment + counted.upvotes * WORTH.upvote;
    return {
      points:
        comments +
        counted.activities * WORTH.activity +
        counted.ratings * WORTH.rating +
        videoPoints(videos.map(({ verdict }) => verdict)).reduce(
          (sum, earned) => sum + earned,
          0,
        ),
      comments,
      activities: counted.activities,
      ratings: counted.ratings,
      ratedDays: counted.rated_days,
      videos: videos.map((v) => ({
        spot: placeName(v.spot_id),
        verdict: v.verdict,
      })),
    };
  };

  return {
    contributions: count,
    async totals(userIds) {
      const ids = [...new Set(userIds)];
      return new Map(
        await Promise.all(
          ids.map(async (id) => [id, (await count(id)).points] as const),
        ),
      );
    },
    async rate(r) {
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*) as n from ratings
        where user_id = ${r.userId} and spot_id = ${r.spotId} and day = ${r.day}`;
      await sql`
        insert into ratings
          (user_id, spot_id, day, hour, stars, wind, water, forecast, created_at)
        values
          (${r.userId}, ${r.spotId}, ${r.day}, ${r.hour}, ${r.stars}, ${r.wind},
           ${r.water}, ${r.forecast && JSON.stringify(r.forecast)}, ${now()})
        on conflict (user_id, spot_id, day) do update set
          hour = excluded.hour, stars = excluded.stars, wind = excluded.wind,
          water = excluded.water, forecast = excluded.forecast`;
      return n === 0;
    },
    async forget(userId) {
      await sql`delete from ratings where user_id = ${userId}`;
      await sql`delete from comment_upvotes where user_id = ${userId}`;
    },
  };
}
