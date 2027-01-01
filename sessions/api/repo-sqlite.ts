/** Riders' sessions in SQLite (./schema.ts). */
import type { Db, Tx } from "../../market/api/src/db.js";
import { kmBetween } from "../../lostfound/shared/match.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { SharedLine } from "../shared/types.js";
import {
  SAME_KM,
  SAME_MINUTES,
  type AwardRow,
  type MapLimit,
  type SessionRow,
  type SessionsRepo,
  type StandingRow,
  type WatchRow,
} from "./repo.js";

/** A little short, so that the box is never too small. */
const KM_A_DEGREE = 111;

interface SessionRecord {
  id: string;
  user_id: string;
  name: string;
  handle: string;
  known: number;
  published: number;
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
  known: Boolean(r.known),
  published: Boolean(r.published),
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

export function sqliteSessionsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): SessionsRepo {
  const read = () => sql`
    select s.id, s.user_id, u.display_name as name, u.handle,
           exists (select 1 from saved_sessions o
                   where o.user_id = s.user_id and o.published) as known,
           s.published, s.sketch,
           s.day, s.km, s.minutes, s.top_knots, s.jibes,
           s.lon, s.lat, s.map_from,
           (select count(*) from saved_session_flags f
            where f.session_id = s.id) as flags
    from saved_sessions s join users u on u.id = s.user_id`;

  const awards = () => sql`
    select a.id, a.user_id as "userId", a.board, a.period, a.value, a.seen,
           u.display_name as name, u.handle
    from session_awards a join users u on u.id = a.user_id`;
  const award = (row: AwardRow): AwardRow => ({
    ...row,
    seen: Boolean(row.seen),
  });
  const stillKnown = () => sql`
    exists (select 1 from saved_sessions s
            where s.user_id = a.user_id and s.published)`;

  /** Whether the rider has as many on the map as they can. */
  const full = async (tx: Tx, userId: string, { since, most }: MapLimit) => {
    const [{ count }] = await tx<{ count: number }[]>`
      select count(*) as count from saved_sessions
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
    async near([lon, lat], km, since) {
      // A box round the place first, and then the distance itself.
      const up = km / KM_A_DEGREE;
      const along = up / Math.cos((lat * Math.PI) / 180);
      const rows = await sql<SessionRecord[]>`
        ${read()} where s.lat between ${lat - up} and ${lat + up}
          and s.lon between ${lon - along} and ${lon + along}
          and (s.published or s.map_from > ${since})
        order by s.day desc, s.created_at desc, s.id desc`;
      return rows
        .map(session)
        .filter(
          ({ at }) => kmBetween({ lon, lat }, { lon: at[0], lat: at[1] }) <= km,
        );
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
    async riders(limit) {
      return sql<MemberRow[]>`
        select u.id as "userId", u.handle, u.display_name as name
        from saved_sessions s join users u on u.id = s.user_id
        where s.published
        group by u.id
        order by max(s.day) desc, u.handle
        limit ${limit}`;
    },
    async known(userId) {
      const rows = await sql`
        select 1 from saved_sessions
        where user_id = ${userId} and published limit 1`;
      return rows.length > 0;
    },
    async lines(id) {
      const rows = await sql<{ lines: string }[]>`
        select lines from saved_sessions where id = ${id}`;
      return rows.length ? (JSON.parse(rows[0].lines) as SharedLine[]) : null;
    },
    async add(s, map) {
      return sql.begin(async (tx) => {
        const saved = await tx`
          select 1 from saved_sessions
          where user_id = ${s.userId} and day = ${s.day}
            and abs(minutes - ${s.minutes}) <= ${SAME_MINUTES}
            and abs(km - ${s.km}) <= ${s.km * SAME_KM}`;
        if (saved.length) return "saved" as const;
        if (map && (await full(tx, s.userId, map))) return "full" as const;
        await tx`
          insert into saved_sessions
            (id, user_id, day, km, minutes, top_knots, jibes, lon, lat, lines,
             published, sketch, map_from, created_at)
          values
            (${s.id}, ${s.userId}, ${s.day}, ${s.km}, ${s.minutes},
             ${s.topKnots}, ${s.jibes}, ${s.at[0]}, ${s.at[1]},
             ${JSON.stringify(s.lines)}, ${s.published}, ${s.sketch},
             ${map ? now() : null}, ${now()})`;
        const rows = await tx<SessionRecord[]>`${read()} where s.id = ${s.id}`;
        return session(rows[0]);
      });
    },
    async setOnMap(id, userId, map) {
      return sql.begin(async (tx) => {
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
    async board(board, from, limit, reader, before) {
      const value =
        board === "speed"
          ? sql`max(s.top_knots)`
          : board === "jibes"
            ? sql`sum(s.jibes)`
            : board === "longest"
              ? sql`max(s.km)`
              : sql`sum(s.km)`;
      const rows = await sql<(StandingRow & { row: number })[]>`
        with ranked as (
          select s.user_id, ${value} as value
          from saved_sessions s
          where s.published ${from ? sql`and s.day >= ${from}` : sql``}
            ${before ? sql`and s.day < ${before}` : sql``}
          group by s.user_id
          having ${value} > 0
        ), placed as (
          select r.user_id as "userId", u.handle, u.display_name as name,
                 r.value,
                 rank() over (order by r.value desc) as place,
                 row_number() over (order by r.value desc, u.handle) as row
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
    async settled() {
      const rows = await sql<{ period: string }[]>`
        select period from award_periods`;
      return rows.map(({ period }) => period);
    },
    async settle(period, winners, at) {
      await sql.begin(async (tx) => {
        const fresh = await tx`
          insert into award_periods (period, settled_at)
          values (${period}, ${at}) on conflict do nothing returning period`;
        if (!fresh.length) return;
        for (const { id, userId, board, value } of winners)
          await tx`
            insert into session_awards (id, user_id, board, period, value)
            values (${id}, ${userId}, ${board}, ${period}, ${value})`;
      });
    },
    async awardsOf(userId) {
      const rows = await sql<AwardRow[]>`
        ${awards()} where a.user_id = ${userId}`;
      return rows.map(award);
    },
    async winners(period) {
      const rows = await sql<AwardRow[]>`
        ${awards()} where a.period = ${period} and ${stillKnown()}
        order by u.handle`;
      return rows.map(award);
    },
    async award(id) {
      const rows = await sql<AwardRow[]>`
        ${awards()} where a.id = ${id} and ${stillKnown()}`;
      return rows.length ? award(rows[0]) : null;
    },
    async seeAwards(userId) {
      await sql`update session_awards set seen = ${true} where user_id = ${userId}`;
    },
    async takeAwards(userId, periods) {
      for (const period of periods)
        await sql`
          delete from session_awards
          where user_id = ${userId} and period = ${period}`;
    },
    async addWatch(watch, at) {
      await sql`
        delete from session_watches where user_id is null and code_until <= ${at}`;
      await sql`
        insert into session_watches (id, secret_hash, code, code_until)
        values (${watch.id}, ${watch.secretHash}, ${watch.code}, ${watch.codeUntil})`;
    },
    async watch(secretHash) {
      const rows = await sql<WatchRow[]>`
        select id, user_id as "userId", linked_at as "linkedAt"
        from session_watches where secret_hash = ${secretHash}`;
      return rows[0] ?? null;
    },
    async linkWatch(code, userId, at) {
      const rows = await sql`
        update session_watches set user_id = ${userId}, linked_at = ${at}
        where code = ${code} and user_id is null and code_until > ${at}
        returning id`;
      return rows.length > 0;
    },
    async watchesOf(userId) {
      return sql<WatchRow[]>`
        select id, user_id as "userId", linked_at as "linkedAt"
        from session_watches where user_id = ${userId}
        order by linked_at, id`;
    },
    async unlinkWatch(id, userId) {
      await sql`
        delete from session_watches where id = ${id} and user_id = ${userId}`;
    },
    async forget(userId) {
      await sql.begin(async (tx) => {
        await tx`delete from session_watches where user_id = ${userId}`;
        await tx`delete from session_awards where user_id = ${userId}`;
        await tx`delete from saved_session_flags where user_id = ${userId}`;
        await tx`delete from saved_sessions where user_id = ${userId}`;
      });
    },
  };
}
