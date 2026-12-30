/** Shared sessions in Postgres (migrations/0001_init.sql, ledger sessions_migrations). */
import type { Db } from "../../market/api/src/db.js";
import type { SharedLine } from "../shared/types.js";
import type { SessionRow, SessionsRepo } from "./repo.js";

interface SessionRecord {
  id: string;
  user_id: string;
  name: string;
  day: string;
  km: number;
  minutes: number;
  top_knots: number | null;
  lon: number;
  lat: number;
  created_at: Date;
  flags: number;
}

const session = (r: SessionRecord): SessionRow => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  day: r.day,
  km: r.km,
  minutes: r.minutes,
  topKnots: r.top_knots,
  at: [r.lon, r.lat],
  createdAt: r.created_at,
  flags: r.flags,
});

export function pgSessionsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): SessionsRepo {
  // The day as text: a date read as a Date is midnight somewhere else.
  const read = () => sql`
    select s.id, s.user_id, u.display_name as name, s.day::text as day,
           s.km, s.minutes, s.top_knots, s.lon, s.lat, s.created_at,
           (select count(*)::int from shared_session_flags f
            where f.session_id = s.id) as flags
    from shared_sessions s join users u on u.id = s.user_id`;

  return {
    async list(since, limit) {
      const rows = await sql<SessionRecord[]>`
        ${read()} where s.created_at > ${since}
        order by s.created_at desc, s.id desc
        limit ${limit}`;
      return rows.map(session);
    },
    async get(id, since) {
      const rows = await sql<SessionRecord[]>`
        ${read()} where s.id = ${id} and s.created_at > ${since}`;
      return rows.length ? session(rows[0]) : null;
    },
    async lines(id, since) {
      const rows = await sql<{ lines: SharedLine[] }[]>`
        select lines from shared_sessions
        where id = ${id} and created_at > ${since}`;
      return rows.length ? rows[0].lines : null;
    },
    async add(s, since, most) {
      return sql.begin(async (tx) => {
        // The rider's row is the lock: of two at once, the second counts the first.
        await tx`select id from users where id = ${s.userId} for update`;
        const [{ count }] = await tx<{ count: number }[]>`
          select count(*)::int as count from shared_sessions
          where user_id = ${s.userId} and created_at > ${since}`;
        if (count >= most) return null;
        await tx`
          insert into shared_sessions
            (id, user_id, day, km, minutes, top_knots, lon, lat, lines, created_at)
          values
            (${s.id}, ${s.userId}, ${s.day}::text::date, ${s.km}, ${s.minutes},
             ${s.topKnots}, ${s.at[0]}, ${s.at[1]},
             ${tx.json(s.lines as never)}, ${now()})`;
        const rows = await tx<SessionRecord[]>`${read()} where s.id = ${s.id}`;
        return session(rows[0]);
      });
    },
    async remove(id) {
      await sql`delete from shared_sessions where id = ${id}`;
    },
    async expire(before) {
      await sql`delete from shared_sessions where created_at <= ${before}`;
    },
    async flag(id, userId) {
      await sql`
        insert into shared_session_flags (session_id, user_id)
        values (${id}, ${userId}) on conflict do nothing`;
    },
    async forget(userId) {
      await sql.begin(async (tx) => {
        await tx`delete from shared_session_flags where user_id = ${userId}`;
        await tx`delete from shared_sessions where user_id = ${userId}`;
      });
    },
  };
}
