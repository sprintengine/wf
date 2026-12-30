/** Lost and found in Postgres (migrations/0001_init.sql, ledger lostfound_migrations). */
import type { Db } from "../../market/api/src/db.js";
import type { AnswerState, Item, Kind } from "../shared/types.js";
import type { AnswerRow, LostFoundRepo, ReportRow } from "./repo.js";

interface ReportRecord {
  id: string;
  kind: Kind;
  item: Item;
  spot_id: string;
  day_from: string;
  day_to: string;
  hidden: boolean;
  details: string;
  photo_key: string | null;
  author_id: string;
  settled: boolean;
  created_at: Date;
  flags: number;
}

interface AnswerRecord {
  id: string;
  report_id: string;
  author_id: string;
  message: string;
  email: string;
  state: AnswerState;
  reply_email: string | null;
  created_at: Date;
}

const report = (r: ReportRecord): ReportRow => ({
  id: r.id,
  kind: r.kind,
  item: r.item,
  spotId: r.spot_id,
  from: r.day_from,
  to: r.day_to,
  hidden: r.hidden,
  details: r.details,
  photoKey: r.photo_key,
  authorId: r.author_id,
  settled: r.settled,
  createdAt: r.created_at,
  flags: r.flags,
});

const answer = (r: AnswerRecord): AnswerRow => ({
  id: r.id,
  reportId: r.report_id,
  authorId: r.author_id,
  message: r.message,
  email: r.email,
  state: r.state,
  replyEmail: r.reply_email,
  createdAt: r.created_at,
});

export function pgLostFoundRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): LostFoundRepo {
  // The days as text: a date read as a Date is midnight somewhere else.
  const read = () => sql`
    select r.id, r.kind, r.item, r.spot_id, r.hidden, r.details, r.photo_key,
           r.author_id, r.settled, r.created_at,
           r.day_from::text as day_from, r.day_to::text as day_to,
           (select count(*)::int from lost_found_flags f
            where f.report_id = r.id) as flags
    from lost_found_reports r`;
  const get = async (id: string) => {
    const rows = await sql<ReportRecord[]>`${read()} where r.id = ${id}`;
    return rows.length ? report(rows[0]) : null;
  };

  return {
    async list({ kind, spotId, since, before, limit }) {
      const rows = await sql<ReportRecord[]>`
        ${read()}
        where not r.settled
        ${kind === null ? sql`` : sql`and r.kind = ${kind}`}
        ${spotId === null ? sql`` : sql`and r.spot_id = ${spotId}`}
        ${since === null ? sql`` : sql`and r.day_to >= ${since}::text::date`}
        ${
          before === null
            ? sql``
            : sql`and (r.created_at, r.id) <
                (select b.created_at, b.id from lost_found_reports b where b.id = ${before})`
        }
        order by r.created_at desc, r.id desc
        limit ${limit}`;
      return rows.map(report);
    },
    get,
    async byAuthor(userId) {
      const rows = await sql<ReportRecord[]>`
        ${read()} where r.author_id = ${userId}
        order by r.created_at desc, r.id desc`;
      return rows.map(report);
    },
    async add(r) {
      await sql`
        insert into lost_found_reports
          (id, kind, item, spot_id, day_from, day_to, hidden, details,
           photo_key, author_id, created_at)
        values
          (${r.id}, ${r.kind}, ${r.item}, ${r.spotId}, ${r.from}::text::date,
           ${r.to}::text::date, ${r.hidden}, ${r.details}, ${r.photoKey},
           ${r.authorId}, ${now()})`;
      return (await get(r.id))!;
    },
    async remove(id) {
      await sql`delete from lost_found_reports where id = ${id}`;
    },
    async expire(before) {
      const rows = await sql<{ photo_key: string | null }[]>`
        delete from lost_found_reports where created_at < ${before}
        returning photo_key`;
      return rows.flatMap((r) => r.photo_key ?? []);
    },
    async answer(a) {
      const rows = await sql<AnswerRecord[]>`
        insert into lost_found_answers
          (id, report_id, author_id, message, email, created_at)
        values
          (${a.id}, ${a.reportId}, ${a.authorId}, ${a.message}, ${a.email},
           ${now()})
        on conflict (report_id, author_id) do nothing
        returning *`;
      return rows.length ? answer(rows[0]) : null;
    },
    async getAnswer(id) {
      const rows = await sql<AnswerRecord[]>`
        select * from lost_found_answers where id = ${id}`;
      return rows.length ? answer(rows[0]) : null;
    },
    async answersTo(reportIds) {
      if (!reportIds.length) return [];
      const rows = await sql<AnswerRecord[]>`
        select * from lost_found_answers
        where report_id in ${sql(reportIds as string[])}
        order by created_at, id`;
      return rows.map(answer);
    },
    async answersBy(userId) {
      const rows = await sql<AnswerRecord[]>`
        select * from lost_found_answers where author_id = ${userId}
        order by created_at desc, id desc`;
      return rows.map(answer);
    },
    async accept(id, replyEmail) {
      return sql.begin(async (tx) => {
        // The report's row is the lock: of two yeses at once, one finds it settled.
        const [settled] = await tx<{ id: string }[]>`
          update lost_found_reports set settled = true
          where not settled and id =
            (select report_id from lost_found_answers
             where id = ${id} and state = 'waiting')
          returning id`;
        if (!settled) return false;
        await tx`
          update lost_found_answers
          set state = case when id = ${id} then 'yes' else 'no' end,
              reply_email = case when id = ${id} then ${replyEmail} end
          where report_id = ${settled.id} and state = 'waiting'`;
        return true;
      });
    },
    async decline(id) {
      const rows = await sql`
        update lost_found_answers set state = 'no'
        where id = ${id} and state = 'waiting' returning id`;
      return rows.length > 0;
    },
    async flag(id, userId) {
      await sql`
        insert into lost_found_flags (report_id, user_id)
        values (${id}, ${userId}) on conflict do nothing`;
    },
    async clearFlags(id) {
      await sql`delete from lost_found_flags where report_id = ${id}`;
    },
    async forget(userId) {
      return sql.begin(async (tx) => {
        await tx`delete from lost_found_flags where user_id = ${userId}`;
        await tx`delete from lost_found_answers where author_id = ${userId}`;
        const rows = await tx<{ photo_key: string | null }[]>`
          delete from lost_found_reports where author_id = ${userId}
          returning photo_key`;
        return rows.flatMap((r) => r.photo_key ?? []);
      });
    },
  };
}
