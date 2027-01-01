/** A NotificationsRepo on plain maps, with the SQLite one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { NotificationTopics, PushTarget } from "../shared/types.js";
import {
  ALL_TOPICS,
  type NewNotification,
  type NotificationRow,
  type NotificationsRepo,
} from "./repo.js";

export function memoryNotificationsRepo(
  users: Pick<MemoryUsersRepo, "peek">,
): NotificationsRepo {
  const starred = new Map<string, string[]>();
  const topics = new Map<string, NotificationTopics>();
  /** The latest last. */
  let rows: (NotificationRow & { pushAfter: Date | null })[] = [];
  const targets = new Map<string, { userId: string; target: PushTarget }>();
  let key: string | null = null;

  const known = (userId: string) => {
    if (!users.peek(userId)) throw new Error(`No user ${userId}`);
  };
  const out = ({ pushAfter: _, ...row }: (typeof rows)[number]) => ({
    ...row,
    comments: [...row.comments],
  });
  const has = (row: NotificationRow) =>
    row.kind === "event" || row.comments.length > 0;

  return {
    async favourites(userId) {
      return [...(starred.get(userId) ?? [])];
    },
    async setFavourites(userId, spotIds) {
      known(userId);
      starred.set(userId, [...spotIds]);
    },
    async followers(spotId, topic) {
      return [...starred]
        .filter(
          ([id, spots]) =>
            spots.includes(spotId) && (topics.get(id) ?? ALL_TOPICS)[topic],
        )
        .map(([id]) => id)
        .sort();
    },
    async topics(userId) {
      return { ...(topics.get(userId) ?? ALL_TOPICS) };
    },
    async setTopics(userId, next) {
      known(userId);
      topics.set(userId, { ...next });
    },
    async add({
      id,
      userId,
      kind,
      on,
      at,
      comment,
      pushAfter,
    }: NewNotification) {
      known(userId);
      const there =
        kind === "comments" &&
        rows.find(
          (row) =>
            row.userId === userId &&
            row.kind === "comments" &&
            row.on.id === on.id &&
            row.unread,
        );
      if (there) {
        rows = [...rows.filter((row) => row !== there), there];
        there.createdAt = at;
        if (comment) there.comments.unshift(comment);
        return;
      }
      rows.push({
        id,
        userId,
        kind,
        on,
        createdAt: at,
        unread: true,
        comments: comment ? [comment] : [],
        pushAfter: pushAfter ?? null,
      });
    },
    async list(userId, limit) {
      return rows
        .map((row, i) => ({ row, i }))
        .filter(({ row }) => row.userId === userId)
        .sort(
          (a, b) =>
            b.row.createdAt.getTime() - a.row.createdAt.getTime() || b.i - a.i,
        )
        .slice(0, limit)
        .map(({ row }) => out(row));
    },
    async unread(userId) {
      return rows.filter((row) => row.userId === userId && row.unread).length;
    },
    async markRead(userId, _at, ids) {
      for (const row of rows)
        if (row.userId === userId && (!ids || ids.includes(row.id))) {
          row.unread = false;
          row.pushAfter = null;
        }
    },
    async remove(ids) {
      rows = rows.filter((row) => !ids.includes(row.id));
    },
    async forgetComment(commentId) {
      for (const row of rows)
        row.comments = row.comments.filter((c) => c.id !== commentId);
      rows = rows.filter(has);
    },
    async forgetSubject({ kind, id }) {
      rows = rows.filter((row) => row.on.kind !== kind || row.on.id !== id);
    },
    async expire(before) {
      rows = rows.filter((row) => row.createdAt >= before);
    },
    async takeDue(at) {
      const due = rows.filter(
        (row) => row.unread && row.pushAfter && row.pushAfter <= at,
      );
      for (const row of due) row.pushAfter = null;
      return due.map(out);
    },
    async targets(userId) {
      return [...targets.values()]
        .filter((t) => t.userId === userId)
        .map((t) => t.target);
    },
    async addTarget(userId, target) {
      known(userId);
      targets.set(target.endpoint, { userId, target });
    },
    async removeTarget(endpoint) {
      targets.delete(endpoint);
    },
    async targetOwner(endpoint) {
      return targets.get(endpoint)?.userId ?? null;
    },
    async pushKey(made) {
      return (key ??= made);
    },
    async forget(userId) {
      rows = rows.filter((row) => row.userId !== userId);
      starred.delete(userId);
      topics.delete(userId);
      for (const [endpoint, t] of targets)
        if (t.userId === userId) targets.delete(endpoint);
    },
  };
}
