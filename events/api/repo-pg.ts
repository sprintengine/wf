/** Events in Postgres (migrations/0001_init.sql, ledger events_migrations). */
import type { Db } from "../../market/api/src/db.js";
import type { EventKind } from "../shared/types.js";
import type { EventRow, EventsRepo } from "./repo.js";

interface EventRecord {
  id: string;
  kind: EventKind;
  title: string;
  spot_id: string;
  day: string;
  time_from: string;
  time_to: string;
  by_name: string | null;
  details: string;
  photo_key: string | null;
  author_id: string;
  going: number;
  flags: number;
}

const event = (r: EventRecord): EventRow => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  spotId: r.spot_id,
  day: r.day,
  from: r.time_from,
  to: r.time_to,
  by: r.by_name,
  details: r.details,
  photoKey: r.photo_key,
  authorId: r.author_id,
  going: r.going,
  flags: r.flags,
});

const photos = (rows: readonly { photo_key: string | null }[]) =>
  rows.flatMap((r) => r.photo_key ?? []);

export function pgEventsRepo(sql: Db): EventsRepo {
  // The day as text: a date read as a Date is midnight somewhere else.
  const read = () => sql`
    select e.id, e.kind, e.title, e.spot_id, e.day::text as day, e.time_from,
           e.time_to, e.by_name, e.details, e.photo_key, e.author_id,
           (select count(*)::int from event_going g
            where g.event_id = e.id) as going,
           (select count(*)::int from event_flags f
            where f.event_id = e.id) as flags
    from events e`;
  const get = async (id: string) => {
    const rows = await sql<EventRecord[]>`${read()} where e.id = ${id}`;
    return rows.length ? event(rows[0]) : null;
  };

  return {
    async list({ from, to, limit }) {
      const rows = await sql<EventRecord[]>`
        ${read()}
        where e.day between ${from}::text::date and ${to}::text::date
        order by e.day, e.time_from, e.id
        limit ${limit}`;
      return rows.map(event);
    },
    get,
    async add(e) {
      await sql`
        insert into events
          (id, kind, title, spot_id, day, time_from, time_to, by_name, details,
           photo_key, author_id)
        values
          (${e.id}, ${e.kind}, ${e.title}, ${e.spotId}, ${e.day}::text::date,
           ${e.from}, ${e.to}, ${e.by}, ${e.details}, ${e.photoKey},
           ${e.authorId})`;
      return (await get(e.id))!;
    },
    async remove(id) {
      await sql`delete from events where id = ${id}`;
    },
    async expire(day) {
      return photos(
        await sql<{ photo_key: string | null }[]>`
          delete from events where day < ${day}::text::date
          returning photo_key`,
      );
    },
    async setGoing(id, userId, going) {
      if (going)
        await sql`
          insert into event_going (event_id, user_id)
          values (${id}, ${userId}) on conflict do nothing`;
      else
        await sql`
          delete from event_going
          where event_id = ${id} and user_id = ${userId}`;
    },
    async goingTo(userId) {
      const rows = await sql<{ event_id: string }[]>`
        select event_id from event_going where user_id = ${userId}`;
      return new Set(rows.map((r) => r.event_id));
    },
    async flag(id, userId) {
      await sql`
        insert into event_flags (event_id, user_id)
        values (${id}, ${userId}) on conflict do nothing`;
    },
    async clearFlags(id) {
      await sql`delete from event_flags where event_id = ${id}`;
    },
    async forget(userId) {
      return sql.begin(async (tx) => {
        await tx`delete from event_flags where user_id = ${userId}`;
        await tx`delete from event_going where user_id = ${userId}`;
        return photos(
          await tx<{ photo_key: string | null }[]>`
            delete from events where author_id = ${userId}
            returning photo_key`,
        );
      });
    },
  };
}
