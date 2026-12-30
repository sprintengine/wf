/**
 * Comments, on whatever on the site has them: what the page and the API
 * (comments/api) say to each other. Plain data, imported by both sides.
 */

/** What can be commented on, as the API's addresses name it. */
export const COMMENT_KINDS = [
  "spots",
  "events",
  "activities",
  "lost-found",
  "listings",
] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

/** The one thing some comments are on. */
export interface CommentsOn {
  kind: CommentKind;
  id: string;
}

export const COMMENT_MAX = 2000;
/** How many comments a page of them holds. */
export const COMMENTS_PAGE = 20;

export interface Comment {
  id: string;
  author: {
    displayName: string;
    avatarUrl: string | null;
    /** On the site's team. */
    staff: boolean;
  };
  body: string;
  createdAt: string;
  /** The reader wrote it. */
  mine: boolean;
  /** How many people have reported it. Sent to the site's team only. */
  reports?: number;
}

export interface CommentsPage {
  /** Newest first. */
  comments: Comment[];
  /** Every comment on it, not only this page of them. */
  count: number;
  /** Whether there are older ones: ask again with `before` the last id here. */
  more: boolean;
  /** What else has reported comments. Sent to the site's team only. */
  reported?: ReportedOn[];
}

export interface ReportedOn {
  name: string;
  /** Its own page, at its comments. */
  href: string;
  count: number;
}
