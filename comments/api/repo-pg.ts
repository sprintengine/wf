/** Spot comments in Postgres (migrations/0001_init.sql, ledger comments_migrations). */
import type { Db } from "../../market/api/src/db.js";
import type { CommentRow, CommentsRepo } from "./repo.js";

interface CommentRecord {
  id: string;
  spot_id: string;
  author_id: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
  body: string;
  created_at: Date;
  reports: number;
}

const row = (r: CommentRecord): CommentRow => ({
  id: r.id,
  spotId: r.spot_id,
  authorId: r.author_id,
  authorName: r.display_name,
  authorAvatarUrl: r.avatar_url,
  authorStaff: r.role === "staff",
  body: r.body,
  createdAt: r.created_at,
  reports: r.reports,
});

export function pgCommentsRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): CommentsRepo {
  const read = () => sql`
    select c.id, c.spot_id, c.author_id, c.body, c.created_at,
           u.display_name, u.avatar_url, u.role,
           (select count(*)::int from spot_comment_reports r
            where r.comment_id = c.id) as reports
    from spot_comments c join users u on u.id = c.author_id`;
  const get = async (id: string) => {
    const rows = await sql<CommentRecord[]>`
      ${read()} where c.id = ${id} and c.status = 'visible'`;
    return rows.length ? row(rows[0]) : null;
  };

  return {
    async list(spotId, { before, limit }) {
      const rows = await sql<CommentRecord[]>`
        ${read()}
        where c.spot_id = ${spotId} and c.status = 'visible'
        ${
          before === null
            ? sql``
            : sql`and (c.created_at, c.id) <
                (select b.created_at, b.id from spot_comments b where b.id = ${before})`
        }
        order by c.created_at desc, c.id desc
        limit ${limit}`;
      return rows.map(row);
    },
    async count(spotId) {
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from spot_comments
        where spot_id = ${spotId} and status = 'visible'`;
      return n;
    },
    get,
    async add(c) {
      await sql`
        insert into spot_comments (id, spot_id, author_id, body, created_at)
        values (${c.id}, ${c.spotId}, ${c.authorId}, ${c.body}, ${now()})`;
      return (await get(c.id))!;
    },
    async remove(id, removedBy) {
      await sql`
        update spot_comments set status = 'removed', removed_by = ${removedBy}
        where id = ${id} and status = 'visible'`;
    },
    async report(id, reporterId) {
      await sql`
        insert into spot_comment_reports (comment_id, reporter_id)
        values (${id}, ${reporterId})
        on conflict do nothing`;
    },
    async clearReports(id) {
      await sql`delete from spot_comment_reports where comment_id = ${id}`;
    },
    async reported() {
      const rows = await sql<{ spot_id: string; n: number }[]>`
        select c.spot_id, count(distinct c.id)::int as n
        from spot_comments c join spot_comment_reports r on r.comment_id = c.id
        where c.status = 'visible'
        group by c.spot_id
        order by n desc, c.spot_id`;
      return rows.map((r) => ({ spotId: r.spot_id, count: r.n }));
    },
    async forgetMember(userId) {
      await sql`
        update spot_comments set body = ''
        where author_id = ${userId} and status = 'removed'`;
    },
  };
}
