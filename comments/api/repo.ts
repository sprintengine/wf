/**
 * The persistence seam for spot comments: `repo-pg.ts` on Postgres,
 * `repo-memory.ts` on a plain map for tests and for running the API with no
 * database. A removed comment stays in the table and is never read back.
 */
export interface CommentRow {
  id: string;
  spotId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorStaff: boolean;
  body: string;
  createdAt: Date;
  reports: number;
}

export interface NewComment {
  id: string;
  spotId: string;
  authorId: string;
  body: string;
}

export interface CommentsRepo {
  /** Newest first, older than the comment `before` when one is given. */
  list(
    spotId: string,
    page: { before: string | null; limit: number },
  ): Promise<CommentRow[]>;
  count(spotId: string): Promise<number>;
  /** Null when there is no such comment, or it was removed. */
  get(id: string): Promise<CommentRow | null>;
  /** The author must already have a row in `users`. */
  add(comment: NewComment): Promise<CommentRow>;
  remove(id: string, removedBy: string): Promise<void>;
  /** A second report from the same person changes nothing. */
  report(id: string, reporterId: string): Promise<void>;
  /** The team looked, and the comment stays. */
  clearReports(id: string): Promise<void>;
  /** The spots with reported comments still up, and how many, most first. */
  reported(): Promise<{ spotId: string; count: number }[]>;
  /**
   * The member deleted their account: the words of their removed comments go.
   * The ones still up stay, under the name `users` now gives them.
   */
  forgetMember(userId: string): Promise<void>;
}
