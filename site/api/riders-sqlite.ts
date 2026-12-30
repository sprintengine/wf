/**
 * The riders seam (./riders.ts) in SQLite: the `rider_profiles` table
 * (./schema.ts).
 */
import type { Db } from "../../market/api/src/db.js";
import { parseCustomRating } from "../../force5/src/stars.js";
import { profileOf, type RiderProfile } from "../shared/rider.js";
import type { RidersRepo } from "./riders.js";

interface RiderRow {
  custom_stars: string | null;
  updated_at: Date;
}

/**
 * What is kept, read back through the same validation it was written
 * through: a rating from before version 3 reads as none, and ours rates.
 */
const toProfile = (r: RiderRow | undefined): RiderProfile => ({
  customStars: r?.custom_stars
    ? parseCustomRating(JSON.parse(r.custom_stars))
    : null,
  updatedAt: r ? r.updated_at.toISOString() : null,
});

export function sqliteRidersRepo(sql: Db): RidersRepo {
  const get = async (id: string) => {
    const rows = await sql<RiderRow[]>`
      select custom_stars, updated_at from rider_profiles
      where user_id = ${id}`;
    return toProfile(rows[0]);
  };
  return {
    get,
    async put(id, input) {
      // The newer wins: an older write, from a device that was offline or
      // behind, leaves the row as it is.
      const kept = profileOf(input);
      const json = (rating: unknown) =>
        rating === null ? null : JSON.stringify(rating);
      await sql`
        insert into rider_profiles (user_id, custom_stars, updated_at)
        values (${id}, ${json(kept.customStars)}, ${new Date(input.updatedAt)})
        on conflict (user_id) do update
          set custom_stars = excluded.custom_stars,
              updated_at = excluded.updated_at
          where rider_profiles.updated_at < excluded.updated_at`;
      return get(id);
    },
    async forget(id) {
      await sql`delete from rider_profiles where user_id = ${id}`;
    },
  };
}
