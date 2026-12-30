/**
 * Comments on the spot pages, mounted at /api/comments by market/api's
 * createApp, which gives the subtree its CORS, optionalAuth and errors.
 * Reading is public; every write needs a session.
 *
 *   GET    /spots/:spotId    a page of a spot's comments, newest first (?before=<id>)
 *   POST   /spots/:spotId    leave one
 *   DELETE /:id              its author, or the site's team
 *   POST   /:id/report       tell the site's team about it
 *   DELETE /:id/reports      the site's team: looked at, and it stays
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES, placeName } from "../../alerts/api/forecast.js";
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
  COMMENT_MAX,
  COMMENTS_PAGE,
  type CommentsPage,
  type SpotComment,
} from "../shared/types.js";
import type { CommentRow, CommentsRepo } from "./repo.js";

export interface CommentsDeps {
  repo: CommentsRepo;
  people: People;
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
    .max(COMMENT_MAX, `Keep it to ${COMMENT_MAX} characters or fewer`),
});

type Env = { Variables: AuthVariables };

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
  limiter = createLimiter(undefined, COMMENT_RATES),
}: CommentsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";

  /** What a reader is sent: never the author's id, and reports only to the team. */
  const view = (
    row: CommentRow,
    userId: string | null,
    staff: boolean,
  ): SpotComment => ({
    id: row.id,
    spotId: row.spotId,
    author: {
      displayName: row.authorName,
      avatarUrl: row.authorAvatarUrl,
      staff: row.authorStaff,
    },
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    mine: row.authorId === userId,
    ...(staff ? { reports: row.reports } : {}),
  });

  const spotOf = (c: Context<Env>): string => {
    const id = c.req.param("spotId") ?? "";
    if (!PLACES.has(id)) fail(404, "not_found", "There is no such spot.");
    return id;
  };

  const commentOf = async (c: Context<Env>): Promise<CommentRow> => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.get(id) : null;
    if (!row) fail(404, "not_found", "That comment has been deleted.");
    return row;
  };

  r.get("/spots/:spotId", async (c) => {
    const spotId = spotOf(c);
    const before = c.req.query("before") ?? null;
    if (before !== null && !ID_PATTERN.test(before))
      fail(400, "invalid", "That did not work. Reload the page and try again.");
    const { userId } = c.var;
    const [rows, count, staff] = await Promise.all([
      // One more than is shown, which is how it knows there are more.
      repo.list(spotId, { before, limit: COMMENTS_PAGE + 1 }),
      repo.count(spotId),
      isStaff(userId),
    ]);
    const page: CommentsPage = {
      comments: rows
        .slice(0, COMMENTS_PAGE)
        .map((row) => view(row, userId, staff)),
      count,
      more: rows.length > COMMENTS_PAGE,
    };
    if (staff)
      page.reported = (await repo.reported()).map((spot) => ({
        ...spot,
        name: placeName(spot.spotId),
      }));
    return c.json(page);
  });

  r.post("/spots/:spotId", requireAuth, jsonBody, async (c) => {
    const spotId = spotOf(c);
    const userId = c.var.userId!;
    const { body } = commentInputSchema.parse(
      await c.req.json().catch(() => null),
    );
    limiter.take(userId, "message");
    const user = await ensureUser(people, userId);
    const row = await repo.add({ id: newId(), spotId, authorId: userId, body });
    return c.json(view(row, userId, user.role === "staff"), 201);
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
