/**
 * Comments, on whatever on the site has them, mounted at /api/comments by market/api's
 * createApp, which gives the subtree its CORS, optionalAuth and errors.
 * Whoever can see a thing can read its comments; every write needs a session.
 *
 *   GET    /mentions         what the reader can name in one, for the @ list
 *   GET    /:kind/:id        a page of one thing's comments, newest first (?before=<id>)
 *   POST   /:kind/:id        leave one
 *   DELETE /:id              its author, or the site's team
 *   POST   /:id/report       tell the site's team about it
 *   DELETE /:id/reports      the site's team: looked at, and it stays
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  createLimiter,
  type Limiter,
  type Rates,
} from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { ID_PATTERN, newId } from "../../market/api/src/ids.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import {
  COMMENT_KINDS,
  COMMENT_MAX,
  COMMENTS_PAGE,
  MENTIONS_MAX,
  type Comment,
  type CommentKind,
  type CommentsOn,
  type CommentsPage,
  type MentionList,
} from "../shared/types.js";
import { marksIn, withoutMarks } from "../shared/marks.js";
import type { Mentions, Resolve } from "./mentions.js";
import type { CommentRow, CommentsRepo } from "./repo.js";

/** Who is asking. */
export interface Reader {
  userId: string | null;
  staff: boolean;
}
/** A thing with comments: its name, and its own page. */
export interface Subject {
  name: string;
  href: string;
}
/** The thing with this id, or null where there is none this reader can see. */
export type FindSubject = (
  id: string,
  reader: Reader,
) => Promise<Subject | null>;

export interface CommentsDeps {
  repo: CommentsRepo;
  people: People;
  /** Each section's own word on what is there, and who may see it. */
  subjects: Record<CommentKind, FindSubject>;
  mentions: Mentions;
  limiter?: Limiter;
}

const SECOND = 1000;
const HOUR = 3600 * SECOND;

/** The community's token buckets under their names; comments use two of them. */
export const COMMENT_RATES: Rates = {
  message: [
    { max: 1, perMs: 3 * SECOND },
    { max: 20, perMs: HOUR },
  ],
  report: [{ max: 10, perMs: 24 * HOUR }],
  thread: [],
  reaction: [],
};

const commentInputSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write something first")
    .refine(
      (body) => withoutMarks(body).length <= COMMENT_MAX,
      `Keep it to ${COMMENT_MAX} characters or fewer`,
    )
    .refine(
      (body) => marksIn(body).length <= MENTIONS_MAX,
      `Mention ${MENTIONS_MAX} things or fewer in one comment`,
    ),
});

type Env = { Variables: AuthVariables };

const ON = `/:kind{${COMMENT_KINDS.join("|")}}/:id` as const;

const jsonBody = bodyLimit({
  maxSize: 16 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That is too much to send at once." },
      413,
    ),
});

export function createCommentsRouter({
  repo,
  people,
  subjects,
  mentions,
  limiter = createLimiter(undefined, COMMENT_RATES),
}: CommentsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";

  /** What a reader is sent: never the author's id, and reports only to the team. */
  const view = async (
    row: CommentRow,
    { userId, staff }: Reader,
    resolve: Resolve,
  ): Promise<Comment> => ({
    id: row.id,
    author: {
      displayName: row.authorName,
      avatarUrl: row.authorAvatarUrl,
      staff: row.authorStaff,
    },
    ...(await mentions.read(row.body, resolve)),
    createdAt: row.createdAt.toISOString(),
    mine: row.authorId === userId,
    ...(staff ? { reports: row.reports } : {}),
  });

  const readerOf = async (c: Context<Env>): Promise<Reader> => ({
    userId: c.var.userId,
    staff: await isStaff(c.var.userId),
  });

  /** What the address names, where the reader can see it. */
  const onOf = async (c: Context<Env>, reader: Reader): Promise<CommentsOn> => {
    const kind = c.req.param("kind") as CommentKind;
    const id = c.req.param("id") ?? "";
    if (!(await subjects[kind](id, reader)))
      fail(404, "not_found", "There is nothing here to comment on any more.");
    return { kind, id };
  };

  const commentOf = async (c: Context<Env>): Promise<CommentRow> => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.get(id) : null;
    if (!row) fail(404, "not_found", "That comment has been deleted.");
    return row;
  };

  r.get("/mentions", requireAuth, async (c) => {
    c.header("Cache-Control", "private, no-store");
    return c.json({
      items: await mentions.list(c.var.userId!),
    } satisfies MentionList);
  });

  r.get(ON, async (c) => {
    const reader = await readerOf(c);
    const on = await onOf(c, reader);
    const before = c.req.query("before") ?? null;
    if (before !== null && !ID_PATTERN.test(before))
      fail(400, "invalid", "That did not work. Reload the page and try again.");
    const resolve = mentions.resolver(reader);
    const [rows, count] = await Promise.all([
      // One more than is shown, which is how it knows there are more.
      repo.list(on, { before, limit: COMMENTS_PAGE + 1 }),
      repo.count(on),
    ]);
    const page: CommentsPage = {
      comments: await Promise.all(
        rows.slice(0, COMMENTS_PAGE).map((row) => view(row, reader, resolve)),
      ),
      count,
      more: rows.length > COMMENTS_PAGE,
    };
    if (reader.staff) {
      const elsewhere = (await repo.reported()).filter(
        (r) => r.on.kind !== on.kind || r.on.id !== on.id,
      );
      const found = await Promise.all(
        elsewhere.map(async ({ on: { kind, id }, count }) => {
          const subject = await subjects[kind](id, reader);
          return subject && { ...subject, count };
        }),
      );
      page.reported = found.filter((r) => r !== null);
    }
    return c.json(page);
  });

  r.post(ON, requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const reader = await readerOf(c);
    const on = await onOf(c, reader);
    const { body } = commentInputSchema.parse(
      await c.req.json().catch(() => null),
    );
    limiter.take(userId, "message");
    const user = await ensureUser(people, userId);
    const resolve = mentions.resolver(reader);
    const kept = await mentions.keep(body, resolve, async (id) => {
      const said = ID_PATTERN.test(id) ? await repo.get(id) : null;
      return said && said.on.kind === on.kind && said.on.id === on.id
        ? said.authorId
        : null;
    });
    if (kept === null)
      return fail(
        400,
        "mention_gone",
        "Something you mentioned isn’t there any more. Take it out and try again.",
      );
    const row = await repo.add({
      id: newId(),
      on,
      authorId: userId,
      body: kept,
    });
    const staff = user.role === "staff";
    return c.json(await view(row, { userId, staff }, resolve), 201);
  });

  r.delete("/:id", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await commentOf(c);
    if (row.authorId !== userId && !(await isStaff(userId)))
      fail(403, "forbidden", "Only its author can delete this comment.");
    await repo.remove(row.id, userId);
    return c.body(null, 204);
  });

  r.post("/:id/report", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await commentOf(c);
    if (row.authorId === userId)
      fail(400, "invalid", "You can delete your own comment.");
    limiter.take(userId, "report");
    await ensureUser(people, userId);
    await repo.report(row.id, userId);
    return c.body(null, 204);
  });

  r.delete("/:id/reports", requireAuth, async (c) => {
    const row = await commentOf(c);
    if (!(await isStaff(c.var.userId)))
      fail(403, "forbidden", "Only the site's team can do that.");
    await repo.clearReports(row.id);
    return c.body(null, 204);
  });

  return r;
}
