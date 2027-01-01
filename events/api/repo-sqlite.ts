/** Events in SQLite (./schema.ts). */
import type { Db, Fragment, Tx } from "../../market/api/src/db.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { EventKind } from "../shared/types.js";
import type { EventRow, EventsRepo, PhotoRow } from "./repo.js";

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

interface PhotoRecord {
  id: string;
  event_id: string;
  user_id: string;
  photo_key: string;
  added_at: Date;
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

const photo = (r: PhotoRecord): PhotoRow => ({
  id: r.id,
  eventId: r.event_id,
  userId: r.user_id,
  photoKey: r.photo_key,
  addedAt: r.added_at,
});

const pictures = (rows: readonly { photo_key: string | null }[]) =>
  rows.flatMap((r) => r.photo_key ?? []);

export function sqliteEventsRepo(sql: Db): EventsRepo {
  const read = () => sql`
    select e.id, e.kind, e.title, e.spot_id, e.day, e.time_from,
           e.time_to, e.by_name, e.details, e.photo_key, e.author_id,
           (select count(*) from event_going g
            where g.event_id = e.id) as going,
           (select count(*) from event_flags f
            where f.event_id = e.id) as flags
    from events e`;
  const get = async (id: string) => {
    const rows = await sql<EventRecord[]>`${read()} where e.id = ${id}`;
    return rows.length ? event(rows[0]) : null;
  };

  /** Deletes these events, and says which pictures went with them. */
  const drop = async (tx: Tx, which: Fragment): Promise<string[]> => {
    const added = await tx<{ photo_key: string }[]>`
      select photo_key from event_photos
      where event_id in (select id from events where ${which})`;
    const own = await tx<{ photo_key: string | null }[]>`
      delete from events where ${which} returning photo_key`;
    return pictures([...own, ...added]);
  };

  return {
    async list({ from, to, limit }) {
      const rows = await sql<EventRecord[]>`
        ${read()}
        where e.day between ${from} and ${to}
        order by e.day, e.time_from, e.id
        limit ${limit}`;
      return rows.map(event);
    },
    get,
    async authors(limit) {
      return sql<MemberRow[]>`
        select u.id as "userId", u.handle, u.display_name as name
        from events e join users u on u.id = e.author_id
        where u.deleted_at is null
        group by u.id
        order by max(e.day) desc, u.handle
        limit ${limit}`;
    },
    async add(e) {
      await sql`
        insert into events
          (id, kind, title, spot_id, day, time_from, time_to, by_name, details,
           photo_key, author_id)
        values
          (${e.id}, ${e.kind}, ${e.title}, ${e.spotId}, ${e.day},
           ${e.from}, ${e.to}, ${e.by}, ${e.details}, ${e.photoKey},
           ${e.authorId})`;
      return (await get(e.id))!;
    },
    async remove(id) {
      return sql.begin((tx) => drop(tx, tx`id = ${id}`));
    },
    async expire(day) {
      return sql.begin((tx) => drop(tx, tx`day < ${day}`));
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
    async goingAmong(userIds) {
      if (!userIds.length) return [];
      return sql<{ eventId: string; userId: string }[]>`
        select event_id as "eventId", user_id as "userId" from event_going
        where user_id in ${sql(userIds)}`;
    },
    async photosOf(eventIds) {
      if (!eventIds.length) return [];
      const rows = await sql<PhotoRecord[]>`
        select id, event_id, user_id, photo_key, added_at from event_photos
        where event_id in ${sql(eventIds)}
        order by added_at, id`;
      return rows.map(photo);
    },
    async addPhotos(added) {
      await sql.begin(async (tx) => {
        for (const p of added)
          await tx`
            insert into event_photos
              (id, event_id, user_id, photo_key, added_at)
            values
              (${p.id}, ${p.eventId}, ${p.userId}, ${p.photoKey}, ${p.addedAt})`;
      });
    },
    async removePhoto(id) {
      await sql`delete from event_photos where id = ${id}`;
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
        const theirs = await drop(tx, tx`author_id = ${userId}`);
        const added = await tx<{ photo_key: string }[]>`
          delete from event_photos where user_id = ${userId}
          returning photo_key`;
        return [...theirs, ...pictures(added)];
      });
    },
  };
}
