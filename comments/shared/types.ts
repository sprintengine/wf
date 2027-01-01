/**
 * Comments, on whatever on the site has them: what the page and the API
 * (comments/api) say to each other. Plain data, imported by both sides.
 */

import type { LevelId } from "../../points/shared/types.js";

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

/** What a comment can name: anything that can be commented on, and a rider. */
export const MENTION_KINDS = [...COMMENT_KINDS, "riders"] as const;
export type MentionKind = (typeof MENTION_KINDS)[number];
/** How many things one comment can name. */
export const MENTIONS_MAX = 10;

/** A stretch of a comment's words that names something. */
export interface Mention {
  kind: MentionKind;
  /** Where it starts in `body`, and how many characters it is. */
  at: number;
  length: number;
  /** Its page, or null where this reader can't open it. */
  href: string | null;
}

/** Something the @ list offers. */
export interface Mentionable {
  /** `authors` is whoever wrote a comment, by the comment's id. */
  kind: MentionKind | "authors";
  id: string;
  name: string;
  detail?: string;
  /** An activity only its rider can see. */
  hidden?: boolean;
  /** A rider the reader has added, and their picture (site/shared/face.ts). */
  friend?: true;
  face?: number;
}

export interface MentionList {
  items: Mentionable[];
}

export interface Comment {
  id: string;
  author: {
    displayName: string;
    avatarUrl: string | null;
    /** Their picture (site/shared/face.ts). An older answer has none. */
    face?: number;
    /** Their page. Null where they have none; an older answer does not say. */
    href?: string | null;
    /** On the site now. Only told to somebody signed in. */
    online?: true;
    /** On the site's team. */
    staff: boolean;
    /** Left out where points are switched off. */
    level?: LevelId;
  };
  /** Plain words, what is named in them included. */
  body: string;
  /** In the order they stand. Left out where nothing is named. */
  mentions?: Mention[];
  createdAt: string;
  /** The reader wrote it. */
  mine: boolean;
  /** How many people upvoted it, and whether the reader did. Left out with points off. */
  upvotes?: number;
  upvoted?: boolean;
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
