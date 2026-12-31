/**
 * The members others can find by nickname: the latest to ride first, then to
 * comment, then whoever added an event. A member who has done none of them is
 * not said to be one.
 */
import type { CommentsRepo } from "../../comments/api/repo.js";
import type { EventsRepo } from "../../events/api/repo.js";
import type { SessionsRepo } from "../../sessions/api/repo.js";
import type { MemberRow } from "./repo.js";

export const ACTIVE_MAX = 500;

export async function activeMembers({
  sessions,
  comments,
  events,
}: {
  sessions?: Pick<SessionsRepo, "riders">;
  comments?: Pick<CommentsRepo, "writers">;
  events?: Pick<EventsRepo, "authors">;
}): Promise<MemberRow[]> {
  const found = await Promise.all([
    sessions?.riders(ACTIVE_MAX) ?? [],
    comments?.writers(ACTIVE_MAX) ?? [],
    events?.authors(ACTIVE_MAX) ?? [],
  ]);
  return [
    ...new Map(found.flat().map((row) => [row.userId, row])).values(),
  ].slice(0, ACTIVE_MAX);
}
