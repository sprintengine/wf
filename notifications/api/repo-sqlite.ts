/** Favourites and notifications in SQLite (./schema.ts). */
import type { Db, Fragment } from "../../market/api/src/db.js";
import type { CommentKind } from "../../comments/shared/types.js";
import type { NotificationKind, PushTarget } from "../shared/types.js";
import {
  ALL_TOPICS,
  type NotificationRow,
  type NotificationsRepo,
} from "./repo.js";

interface Row {
  id: string;
  user_id: string;
  kind: NotificationKind;
  subject_kind: CommentKind;
  subject_id: string;
  created_at: Date;
  read_at: Date | null;
}

export function sqliteNotificationsRepo(sql: Db): NotificationsRepo {
  const rowsOf = async (rows: Row[]): Promise<NotificationRow[]> => {
    if (!rows.length) return [];
    const said = await sql<
      { notification_id: string; id: string; authorId: string }[]
    >`
      select notification_id, comment_id as id, author_id as "authorId"
      from notification_comments
      where notification_id in ${sql(rows.map((row) => row.id))}
      order by created_at desc, rowid desc`;
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      kind: row.kind,
      on: { kind: row.subject_kind, id: row.subject_id },
      createdAt: row.created_at,
      unread: row.read_at === null,
      comments: said
        .filter((c) => c.notification_id === row.id)
        .map(({ id, authorId }) => ({ id, authorId })),
    }));
  };
  const dropEmpty = (which: Fragment) => sql`
    delete from notifications where kind <> 'event' and ${which}
      and not exists (select 1 from notification_comments c
        where c.notification_id = notifications.id)`;

  return {
    async favourites(userId) {
      const rows = await sql<{ spot_id: string }[]>`
        select spot_id from favourite_spots where user_id = ${userId}
        order by place`;
      return rows.map((row) => row.spot_id);
    },
    async setFavourites(userId, spotIds) {
      await sql.begin(async (tx) => {
        await tx`delete from favourite_spots where user_id = ${userId}`;
        await tx`
          insert into favourite_spots (user_id, spot_id, place)
          select ${userId}, value, key from json_each(${JSON.stringify(spotIds)})`;
      });
    },
    async followers(spotId, topic) {
      const rows = await sql<{ user_id: string }[]>`
        select f.user_id from favourite_spots f
        left join notification_settings s on s.user_id = f.user_id
        where f.spot_id = ${spotId} and coalesce(s.${sql(topic)}, 1) = 1
        order by f.user_id`;
      return rows.map((row) => row.user_id);
    },

    async topics(userId) {
      const [row] = await sql<Record<keyof typeof ALL_TOPICS, number>[]>`
        select replies, events, comments from notification_settings
        where user_id = ${userId}`;
      return row
        ? {
            replies: Boolean(row.replies),
            events: Boolean(row.events),
            comments: Boolean(row.comments),
          }
        : { ...ALL_TOPICS };
    },
    async setTopics(userId, { replies, events, comments }) {
      await sql`
        insert into notification_settings (user_id, replies, events, comments)
        values (${userId}, ${replies}, ${events}, ${comments})
        on conflict (user_id) do update set replies = excluded.replies,
          events = excluded.events, comments = excluded.comments`;
    },

    async add({ id, userId, kind, on, at, comment, pushAfter }) {
      await sql.begin(async (tx) => {
        const [there] =
          kind === "comments"
            ? await tx<{ id: string }[]>`
                update notifications set created_at = ${at}
                where user_id = ${userId} and subject_id = ${on.id}
                  and kind = 'comments' and read_at is null
                returning id`
            : [];
        if (!there)
          await tx`
            insert into notifications
              (id, user_id, kind, subject_kind, subject_id, created_at, push_after)
            values (${id}, ${userId}, ${kind}, ${on.kind}, ${on.id}, ${at},
              ${pushAfter ?? null})`;
        if (comment)
          await tx`
            insert into notification_comments
              (notification_id, comment_id, author_id, created_at)
            values (${there?.id ?? id}, ${comment.id}, ${comment.authorId}, ${at})`;
      });
    },
    async list(userId, limit) {
      return rowsOf(
        await sql<Row[]>`
          select * from notifications where user_id = ${userId}
          order by created_at desc, rowid desc limit ${limit}`,
      );
    },
    async unread(userId) {
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*) as n from notifications
        where user_id = ${userId} and read_at is null`;
      return n;
    },
    async markRead(userId, at, ids) {
      await sql`
        update notifications set read_at = ${at}, push_after = null
        where user_id = ${userId} and read_at is null
          ${ids ? sql`and id in ${sql(ids)}` : sql``}`;
    },
    async remove(ids) {
      await sql`delete from notifications where id in ${sql(ids)}`;
    },
    async forgetComment(commentId) {
      const rows = await sql<{ notification_id: string }[]>`
        delete from notification_comments where comment_id = ${commentId}
        returning notification_id`;
      if (rows.length)
        await dropEmpty(
          sql`id in ${sql(rows.map((row) => row.notification_id))}`,
        );
    },
    async forgetSubject({ kind, id }) {
      await sql`
        delete from notifications
        where subject_kind = ${kind} and subject_id = ${id}`;
    },
    async expire(before) {
      await sql`delete from notifications where created_at < ${before}`;
    },

    async takeDue(at) {
      const taken = await sql<Row[]>`
        update notifications set push_after = null
        where push_after <= ${at} and read_at is null
        returning *`;
      return rowsOf(taken);
    },
    async targets(userId) {
      const rows = await sql<
        { endpoint: string; p256dh: string; auth: string }[]
      >`
        select endpoint, p256dh, auth from push_targets
        where user_id = ${userId} order by rowid`;
      return rows.map(({ endpoint, p256dh, auth }): PushTarget => ({
        endpoint,
        keys: { p256dh, auth },
      }));
    },
    async addTarget(userId, { endpoint, keys }) {
      await sql`
        insert into push_targets (endpoint, user_id, p256dh, auth)
        values (${endpoint}, ${userId}, ${keys.p256dh}, ${keys.auth})
        on conflict (endpoint) do update set user_id = excluded.user_id,
          p256dh = excluded.p256dh, auth = excluded.auth`;
    },
    async removeTarget(endpoint) {
      await sql`delete from push_targets where endpoint = ${endpoint}`;
    },
    async targetOwner(endpoint) {
      const [row] = await sql<{ user_id: string }[]>`
        select user_id from push_targets where endpoint = ${endpoint}`;
      return row?.user_id ?? null;
    },
    async pushKey(made) {
      await sql`
        insert into push_key (only_one, jwk) values (1, ${made})
        on conflict do nothing`;
      const [row] = await sql<{ jwk: string }[]>`select jwk from push_key`;
      return row.jwk;
    },

    async forget(userId) {
      await sql`delete from notifications where user_id = ${userId}`;
      await sql`delete from push_targets where user_id = ${userId}`;
      await sql`delete from favourite_spots where user_id = ${userId}`;
      await sql`delete from notification_settings where user_id = ${userId}`;
    },
  };
}
