/** A CommentsRepo on a plain map, with the SQLite one's semantics. */
import { membersOf, type MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { CommentsOn } from "../shared/types.js";
import type { CommentRow, CommentsRepo, NewComment } from "./repo.js";

/** With a look at the stored words, a removed comment's too, for tests. */
export interface MemoryCommentsRepo extends CommentsRepo {
  peek(id: string): string | null;
}

const same = (a: CommentsOn, b: CommentsOn) =>
  a.kind === b.kind && a.id === b.id;

export function memoryCommentsRepo(
  users: Pick<MemoryUsersRepo, "peek" | "isForgotten">,
  now: () => Date = () => new Date(),
): MemoryCommentsRepo {
  interface Kept extends NewComment {
    createdAt: Date;
    order: number;
    removed: boolean;
    reporters: Set<string>;
    upvoters: Set<string>;
  }
  const kept = new Map<string, Kept>();
  const visible = () => [...kept.values()].filter((c) => !c.removed);
  const row = (c: Kept, readerId: string | null = null): CommentRow => {
    const author = users.peek(c.authorId)!;
    return {
      id: c.id,
      on: c.on,
      authorId: c.authorId,
      authorName: author.displayName,
      authorAvatarUrl: author.avatarUrl,
      authorStaff: author.role === "staff",
      body: c.body,
      createdAt: c.createdAt,
      reports: c.reporters.size,
      upvotes: c.upvoters.size,
      upvoted: readerId !== null && c.upvoters.has(readerId),
    };
  };

  return {
    peek: (id) => kept.get(id)?.body ?? null,
    async list(on, { before, limit }, readerId) {
      const from = before === null ? Infinity : (kept.get(before)?.order ?? 0);
      return visible()
        .filter((c) => same(c.on, on) && c.order < from)
        .sort((a, b) => b.order - a.order)
        .slice(0, limit)
        .map((c) => row(c, readerId));
    },
    async count(on) {
      return visible().filter((c) => same(c.on, on)).length;
    },
    async writers(limit) {
      const latest = visible().sort((a, b) => b.order - a.order);
      return membersOf(
        users,
        latest.map((c) => c.authorId),
        limit,
      );
    },
    async get(id, readerId) {
      const c = kept.get(id);
      return c && !c.removed ? row(c, readerId) : null;
    },
    async add(comment) {
      if (!users.peek(comment.authorId))
        throw new Error(`No user ${comment.authorId}`);
      const c: Kept = {
        ...comment,
        createdAt: now(),
        order: kept.size + 1,
        removed: false,
        reporters: new Set(),
        upvoters: new Set(),
      };
      kept.set(c.id, c);
      return row(c);
    },
    async remove(id) {
      const c = kept.get(id);
      if (c) c.removed = true;
    },
    async report(id, reporterId) {
      kept.get(id)?.reporters.add(reporterId);
    },
    async upvote(id, userId, on) {
      const upvoters = kept.get(id)?.upvoters;
      if (on) upvoters?.add(userId);
      else upvoters?.delete(userId);
    },
    async clearReports(id) {
      kept.get(id)?.reporters.clear();
    },
    async reported() {
      const counts = new Map<string, { on: CommentsOn; count: number }>();
      for (const { on, reporters } of visible()) {
        if (!reporters.size) continue;
        const name = `${on.kind}/${on.id}`;
        counts.set(name, { on, count: (counts.get(name)?.count ?? 0) + 1 });
      }
      return [...counts]
        .sort(([a, x], [b, y]) => y.count - x.count || a.localeCompare(b))
        .map(([, counted]) => counted);
    },
    async forgetMember(userId) {
      for (const c of kept.values())
        if (c.authorId === userId && c.removed) c.body = "";
    },
  };
}
