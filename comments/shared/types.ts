/**
 * Comments on a spot page: what the page and the API (comments/api) say to
 * each other. Plain data, imported by both sides.
 */

export const COMMENT_MAX = 2000;
/** How many comments a page of them holds. */
export const COMMENTS_PAGE = 20;

export interface SpotComment {
  id: string;
  spotId: string;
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
  comments: SpotComment[];
  /** Every comment on the spot, not only this page of them. */
  count: number;
  /** Whether there are older ones: ask again with `before` the last id here. */
  more: boolean;
  /** The spots with reported comments. Sent to the site's team only. */
  reported?: ReportedSpot[];
}

export interface ReportedSpot {
  spotId: string;
  name: string;
  count: number;
}
