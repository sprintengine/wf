/** A CommentsRepo on a plain map, with the Postgres one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { CommentRow, CommentsRepo, NewComment } from "./repo.js";

/** With a look at the stored words, a removed comment's too, for tests. */
export interface MemoryCommentsRepo extends CommentsRepo {
  peek(id: string): string | null;
}

export function memoryCommentsRepo(
  users: Pick<MemoryUsersRepo, "peek">,
  now: () => Date = () => new Date(),
): MemoryCommentsRepo {
  interface Kept extends NewComment {
    createdAt: Date;
    order: number;
    removed: boolean;
    reporters: Set<string>;
  }
  const kept = new Map<string, Kept>();
  const visible = () => [...kept.values()].filter((c) => !c.removed);
  const row = (c: Kept): CommentRow => {
    const author = users.peek(c.authorId)!;
    return {
      id: c.id,
      spotId: c.spotId,
      authorId: c.authorId,
      authorName: author.displayName,
      authorAvatarUrl: author.avatarUrl,
      authorStaff: author.role === "staff",
      body: c.body,
      createdAt: c.createdAt,
      reports: c.reporters.size,
    };
  };

  return {
    peek: (id) => kept.get(id)?.body ?? null,
    async list(spotId, { before, limit }) {
      const from = before === null ? Infinity : (kept.get(before)?.order ?? 0);
      return visible()
        .filter((c) => c.spotId === spotId && c.order < from)
        .sort((a, b) => b.order - a.order)
        .slice(0, limit)
        .map(row);
    },
    async count(spotId) {
      return visible().filter((c) => c.spotId === spotId).length;
    },
    async get(id) {
      const c = kept.get(id);
      return c && !c.removed ? row(c) : null;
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
    async clearReports(id) {
      kept.get(id)?.reporters.clear();
    },
    async reported() {
      const counts = new Map<string, number>();
      for (const c of visible())
        if (c.reporters.size)
          counts.set(c.spotId, (counts.get(c.spotId) ?? 0) + 1);
      return [...counts]
        .map(([spotId, count]) => ({ spotId, count }))
        .sort((a, b) => b.count - a.count || a.spotId.localeCompare(b.spotId));
    },
    async forgetMember(userId) {
      for (const c of kept.values())
        if (c.authorId === userId && c.removed) c.body = "";
    },
  };
}
