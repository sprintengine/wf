/** Riders' sessions in Postgres (sessions/api/migrations, ledger sessions_migrations). */
import type { Db } from "../../market/api/src/db.js";
import type { SharedLine } from "../shared/types.js";
import {
  SAME_KM,
  SAME_MINUTES,
  type MapLimit,
  type SessionRow,
  type SessionsRepo,
  type StandingRow,
} from "./repo.js";

interface SessionRecord {
  id: string;
  user_id: string;
  name: string;
  handle: string;
  known: boolean;
  published: boolean;
  sketch: string;
  day: string;
  km: number;
  minutes: number;
  top_knots: number | null;
  jibes: number;
  lon: number;
  lat: number;
  map_from: Date | null;
  flags: number;
}

const session = (r: SessionRecord): SessionRow => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  handle: r.handle,
  known: r.known,
  published: r.published,
  sketch: r.sketch,
  day: r.day,
  km: r.km,
  minutes: r.minutes,
  topKnots: r.top_knots,
  jibes: r.jibes,
  at: [r.lon, r.lat],
  mapFrom: r.map_from,
  flags: r.flags,
});

export function pgSessionsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): SessionsRepo {
  // The day as text: a date read as a Date is midnight somewhere else.
  const read = () => sql`
    select s.id, s.user_id, u.display_name as name, u.handle,
           exists (select 1 from saved_sessions o
                   where o.user_id = s.user_id and o.published) as known,
           s.published, s.sketch,
           s.day::text as day, s.km, s.minutes, s.top_knots, s.jibes,
           s.lon, s.lat, s.map_from,
           (select count(*)::int from saved_session_flags f
            where f.session_id = s.id) as flags
    from saved_sessions s join users u on u.id = s.user_id`;

  /** The rider's own row is the lock: of two at once, the second sees the first. */
  const lock = (tx: Db, userId: string) =>
    tx`select id from users where id = ${userId} for update`;

  /** Whether the rider has as many on the map as they can. */
  const full = async (tx: Db, userId: string, { since, most }: MapLimit) => {
    const [{ count }] = await tx<{ count: number }[]>`
      select count(*)::int as count from saved_sessions
      where user_id = ${userId} and map_from > ${since}`;
    return count >= most;
  };

  return {
    async onMap(since, limit) {
      const rows = await sql<SessionRecord[]>`
        ${read()} where s.map_from > ${since}
        order by s.map_from desc, s.id desc
        limit ${limit}`;
      return rows.map(session);
    },
    async of(userId) {
      const rows = await sql<SessionRecord[]>`
        ${read()} where s.user_id = ${userId}
        order by s.day desc, s.created_at desc, s.id desc`;
      return rows.map(session);
    },
    async get(id) {
      const rows = await sql<SessionRecord[]>`${read()} where s.id = ${id}`;
      return rows.length ? session(rows[0]) : null;
    },
    async lines(id) {
      const rows = await sql<{ lines: SharedLine[] }[]>`
        select lines from saved_sessions where id = ${id}`;
      return rows.length ? rows[0].lines : null;
    },
    async add(s, map) {
      return sql.begin(async (begun) => {
        const tx = begun as unknown as Db;
        await lock(tx, s.userId);
        const saved = await tx`
          select 1 from saved_sessions
          where user_id = ${s.userId} and day = ${s.day}::text::date
            and abs(minutes - ${s.minutes}) <= ${SAME_MINUTES}
            and abs(km - ${s.km}) <= ${s.km * SAME_KM}`;
        if (saved.length) return "saved" as const;
        if (map && (await full(tx, s.userId, map))) return "full" as const;
        await tx`
          insert into saved_sessions
            (id, user_id, day, km, minutes, top_knots, jibes, lon, lat, lines,
             published, sketch, map_from, created_at)
          values
            (${s.id}, ${s.userId}, ${s.day}::text::date, ${s.km}, ${s.minutes},
             ${s.topKnots}, ${s.jibes}, ${s.at[0]}, ${s.at[1]},
             ${tx.json(s.lines as never)}, ${s.published}, ${s.sketch},
             ${map ? now() : null}, ${now()})`;
        const rows = await tx<SessionRecord[]>`${read()} where s.id = ${s.id}`;
        return session(rows[0]);
      });
    },
    async setOnMap(id, userId, map) {
      return sql.begin(async (begun) => {
        const tx = begun as unknown as Db;
        await lock(tx, userId);
        if (map && (await full(tx, userId, map))) return false;
        await tx`
          update saved_sessions set map_from = ${map ? now() : null}
          where id = ${id} and user_id = ${userId}`;
        return true;
      });
    },
    async remove(id) {
      await sql`delete from saved_sessions where id = ${id}`;
    },
    async flag(id, userId) {
      await sql`
        insert into saved_session_flags (session_id, user_id)
        values (${id}, ${userId}) on conflict do nothing`;
    },
    async setPublished(id, published) {
      await sql`
        update saved_sessions set published = ${published} where id = ${id}`;
    },
    async board(board, from, limit, reader) {
      const value =
        board === "speed"
          ? sql`max(s.top_knots)`
          : board === "jibes"
            ? sql`sum(s.jibes)::real`
            : board === "longest"
              ? sql`max(s.km)`
              : sql`sum(s.km)`;
      const rows = await sql<(StandingRow & { row: number })[]>`
        with ranked as (
          select s.user_id, ${value} as value
          from saved_sessions s
          where s.published ${from ? sql`and s.day >= ${from}::text::date` : sql``}
          group by s.user_id
          having ${value} > 0
        ), placed as (
          select r.user_id as "userId", u.handle, u.display_name as name,
                 r.value,
                 rank() over (order by r.value desc)::int as place,
                 row_number() over (order by r.value desc, u.handle)::int as row
          from ranked r join users u on u.id = r.user_id
        )
        select * from placed
        where row <= ${limit} or "userId" = ${reader}
        order by row`;
      return rows.map(({ userId, handle, name, value, place }) => ({
        userId,
        handle,
        name,
        value,
        place,
      }));
    },
    async forget(userId) {
      await sql.begin(async (tx) => {
        await tx`delete from saved_session_flags where user_id = ${userId}`;
        await tx`delete from saved_sessions where user_id = ${userId}`;
      });
    },
  };
}
