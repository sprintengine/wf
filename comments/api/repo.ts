/**
 * The persistence seam for comments: `repo-sqlite.ts` on the site's database,
 * `repo-memory.ts` on a plain map for tests. A removed comment stays in the
 * table and is never read back.
 */
import type { MemberRow } from "../../site/api/repo.js";
import type { CommentsOn } from "../shared/types.js";

export interface CommentRow {
  id: string;
  on: CommentsOn;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorStaff: boolean;
  body: string;
  createdAt: Date;
  reports: number;
  upvotes: number;
  /** Whether the reader is one of them. */
  upvoted: boolean;
}

export interface NewComment {
  id: string;
  on: CommentsOn;
  authorId: string;
  body: string;
}

export interface CommentsRepo {
  /** Newest first, older than the comment `before` when one is given. */
  list(
    on: CommentsOn,
    page: { before: string | null; limit: number },
    readerId?: string | null,
  ): Promise<CommentRow[]>;
  count(on: CommentsOn): Promise<number>;
  /** The members with a comment still up, the latest to write first. */
  writers(limit: number): Promise<MemberRow[]>;
  /** Null when there is no such comment, or it was removed. */
  get(id: string, readerId?: string | null): Promise<CommentRow | null>;
  /** The author must already have a row in `users`. */
  add(comment: NewComment): Promise<CommentRow>;
  remove(id: string, removedBy: string): Promise<void>;
  /** A second report from the same person changes nothing. */
  report(id: string, reporterId: string): Promise<void>;
  /** One from each person, given or taken back. */
  upvote(id: string, userId: string, on: boolean): Promise<void>;
  /** The team looked, and the comment stays. */
  clearReports(id: string): Promise<void>;
  /** What has reported comments still up, and how many, most first. */
  reported(): Promise<{ on: CommentsOn; count: number }[]>;
  /**
   * The member deleted their account: the words of their removed comments go.
   * The ones still up stay, under the name `users` now gives them.
   */
  forgetMember(userId: string): Promise<void>;
}
