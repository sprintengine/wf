/** Friends in SQLite (./schema.ts). */
import type { Db } from "../../market/api/src/db.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { FriendsRepo } from "./repo.js";

export function sqliteFriendsRepo(sql: Db): FriendsRepo {
  const member = () => sql`u.id as "userId", u.handle, u.display_name as name`;
  return {
    async of(userId) {
      return sql<MemberRow[]>`
        select ${member()} from friends f join users u on u.id = f.friend_id
        where f.user_id = ${userId} and u.deleted_at is null
        order by u.display_name collate nocase, u.handle`;
    },
    async mutual(userId) {
      return sql<MemberRow[]>`
        select ${member()} from friends f
        join friends back
          on back.user_id = f.friend_id and back.friend_id = f.user_id
        join users u on u.id = f.friend_id
        where f.user_id = ${userId} and u.deleted_at is null
        order by u.display_name collate nocase, u.handle`;
    },
    async addedYou(userId) {
      return sql<MemberRow[]>`
        select ${member()} from friends f join users u on u.id = f.user_id
        where f.friend_id = ${userId} and u.deleted_at is null
          and not exists (select 1 from friends mine
            where mine.user_id = ${userId} and mine.friend_id = f.user_id)
          and not exists (select 1 from friends_ignored i
            where i.user_id = ${userId} and i.ignored_id = f.user_id)
        order by f.created_at desc, f.rowid desc`;
    },
    async has(userId, friendId) {
      const rows = await sql`
        select 1 from friends
        where user_id = ${userId} and friend_id = ${friendId}`;
      return rows.length > 0;
    },
    async add(userId, friendId) {
      await sql`
        insert into friends (user_id, friend_id)
        values (${userId}, ${friendId}) on conflict do nothing`;
      await sql`
        delete from friends_ignored
        where user_id = ${userId} and ignored_id = ${friendId}`;
    },
    async remove(userId, friendId) {
      await sql`
        delete from friends
        where user_id = ${userId} and friend_id = ${friendId}`;
    },
    async ignore(userId, ignoredId) {
      await sql`
        insert into friends_ignored (user_id, ignored_id)
        values (${userId}, ${ignoredId}) on conflict do nothing`;
    },
    async settings(userId, code) {
      await sql`
        insert into friend_settings (user_id, code)
        values (${userId}, ${code}) on conflict (user_id) do nothing`;
      const [row] = await sql<
        { code: string; by_email: number; show_online: number }[]
      >`
        select code, by_email, show_online from friend_settings where user_id = ${userId}`;
      return {
        code: row.code,
        byEmail: Boolean(row.by_email),
        showOnline: Boolean(row.show_online),
      };
    },
    async change(userId, { byEmail, showOnline }) {
      await sql`
        update friend_settings set
          by_email = coalesce(${byEmail ?? null}, by_email),
          show_online = coalesce(${showOnline ?? null}, show_online)
        where user_id = ${userId}`;
    },
    async seen(userId, at, since) {
      await sql`
        insert into online (user_id, seen_at) values (${userId}, ${at})
        on conflict (user_id) do update set seen_at = excluded.seen_at`;
      await sql`delete from online where seen_at < ${since}`;
    },
    async online(since) {
      const rows = await sql<{ id: string }[]>`
        select o.user_id as id from online o
        left join friend_settings s on s.user_id = o.user_id
        where o.seen_at >= ${since} and coalesce(s.show_online, 1) = 1`;
      return new Set(rows.map((row) => row.id));
    },
    async byEmail(userId) {
      const rows = await sql`
        select 1 from friend_settings where user_id = ${userId} and not by_email`;
      return rows.length === 0;
    },
    async owner(code) {
      const rows = await sql<{ user_id: string }[]>`
        select user_id from friend_settings where code = ${code}`;
      return rows.length ? rows[0].user_id : null;
    },
    async forget(userId) {
      await sql`
        delete from friends where user_id = ${userId} or friend_id = ${userId}`;
      await sql`
        delete from friends_ignored
        where user_id = ${userId} or ignored_id = ${userId}`;
      await sql`delete from online where user_id = ${userId}`;
      await sql`delete from friend_settings where user_id = ${userId}`;
    },
  };
}
