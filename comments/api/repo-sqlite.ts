/** Comments in SQLite (./schema.ts). */
import type { Db } from "../../market/api/src/db.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { CommentKind } from "../shared/types.js";
import type { CommentRow, CommentsRepo } from "./repo.js";

interface CommentRecord {
  id: string;
  kind: CommentKind;
  subject_id: string;
  author_id: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
  body: string;
  created_at: Date;
  reports: number;
  upvotes: number;
  upvoted: number;
}

const row = (r: CommentRecord): CommentRow => ({
  id: r.id,
  on: { kind: r.kind, id: r.subject_id },
  authorId: r.author_id,
  authorName: r.display_name,
  authorAvatarUrl: r.avatar_url,
  authorStaff: r.role === "staff",
  body: r.body,
  createdAt: r.created_at,
  reports: r.reports,
  upvotes: r.upvotes,
  upvoted: r.upvoted === 1,
});

export function sqliteCommentsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): CommentsRepo {
  const read = (readerId: string | null) => sql`
    select c.id, c.kind, c.subject_id, c.author_id, c.body, c.created_at,
           u.display_name, u.avatar_url, u.role,
           (select count(*) from comment_reports r
            where r.comment_id = c.id) as reports,
           (select count(*) from comment_upvotes v
            where v.comment_id = c.id) as upvotes,
           exists (select 1 from comment_upvotes v
            where v.comment_id = c.id and v.user_id = ${readerId}) as upvoted
    from comments c join users u on u.id = c.author_id`;
  const get = async (id: string, readerId: string | null = null) => {
    const rows = await sql<CommentRecord[]>`
      ${read(readerId)} where c.id = ${id} and c.status = 'visible'`;
    return rows.length ? row(rows[0]) : null;
  };

  return {
    async list(on, { before, limit }, readerId = null) {
      const rows = await sql<CommentRecord[]>`
        ${read(readerId)}
        where c.kind = ${on.kind} and c.subject_id = ${on.id} and c.status = 'visible'
        ${
          before === null
            ? sql``
            : sql`and (c.created_at, c.id) <
                (select b.created_at, b.id from comments b where b.id = ${before})`
        }
        order by c.created_at desc, c.id desc
        limit ${limit}`;
      return rows.map(row);
    },
    async count(on) {
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*) as n from comments
        where kind = ${on.kind} and subject_id = ${on.id} and status = 'visible'`;
      return n;
    },
    async writers(limit) {
      return sql<MemberRow[]>`
        select u.id as "userId", u.handle, u.display_name as name
        from comments c join users u on u.id = c.author_id
        where c.status = 'visible' and u.deleted_at is null
        group by u.id
        order by max(c.created_at) desc, u.handle
        limit ${limit}`;
    },
    get,
    async add(c) {
      await sql`
        insert into comments (id, kind, subject_id, author_id, body, created_at)
        values (${c.id}, ${c.on.kind}, ${c.on.id}, ${c.authorId}, ${c.body}, ${now()})`;
      return (await get(c.id))!;
    },
    async remove(id, removedBy) {
      await sql`
        update comments set status = 'removed', removed_by = ${removedBy}
        where id = ${id} and status = 'visible'`;
    },
    async report(id, reporterId) {
      await sql`
        insert into comment_reports (comment_id, reporter_id)
        values (${id}, ${reporterId})
        on conflict do nothing`;
    },
    async upvote(id, userId, on) {
      if (on)
        await sql`
          insert into comment_upvotes (comment_id, user_id)
          values (${id}, ${userId})
          on conflict do nothing`;
      else
        await sql`
          delete from comment_upvotes
          where comment_id = ${id} and user_id = ${userId}`;
    },
    async clearReports(id) {
      await sql`delete from comment_reports where comment_id = ${id}`;
    },
    async reported() {
      const rows = await sql<
        { kind: CommentKind; subject_id: string; n: number }[]
      >`
        select c.kind, c.subject_id, count(distinct c.id) as n
        from comments c join comment_reports r on r.comment_id = c.id
        where c.status = 'visible'
        group by c.kind, c.subject_id
        order by n desc, c.kind, c.subject_id`;
      return rows.map((r) => ({
        on: { kind: r.kind, id: r.subject_id },
        count: r.n,
      }));
    },
    async forgetMember(userId) {
      await sql`
        update comments set body = ''
        where author_id = ${userId} and status = 'removed'`;
    },
  };
}
