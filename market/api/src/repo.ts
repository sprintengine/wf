/**
 * The persistence seam. `app.ts` talks only to this interface; `repo-sqlite.ts`
 * implements it on the site's database and `repo-memory.ts` on plain arrays
 * for tests. People are not kept here:
 * sellers and reviewers are rows of the site's `users` table (site/api/repo.ts),
 * which this repo only joins against.
 */
import type {
  Listing,
  ListingQuery,
  ListingStatus,
  Page,
  ReportedListing,
  ReportReason,
  Review,
  SellerPage,
} from "../../shared/types.js";
import type {
  ListingInputParsed,
  ReviewInputParsed,
} from "../../shared/validate.js";

export type ListingFields = Omit<ListingInputParsed, "photos">;

/** A photo row as the API wants it stored, positions already assigned. */
export interface PhotoRow {
  id: string;
  storageKey: string;
  url: string;
  width: number | null;
  height: number | null;
  position: number;
}

export interface NewReport {
  id: string;
  listingId: string;
  reporterId: string;
  reason: ReportReason;
  note: string | null;
}

export interface ModLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetType: "listing" | "user";
  targetId: string;
  reason: string | null;
}

/** Listings of a suspended seller are left out of every list but the seller's own. */
export interface Repo {
  listListings(
    query: ListingQuery,
    viewerId: string | null,
  ): Promise<Page<Listing>>;
  getListing(id: string, viewerId: string | null): Promise<Listing | null>;
  /** The listing's photo rows, in position order, regardless of status. */
  listingPhotos(id: string): Promise<PhotoRow[]>;
  createListing(
    id: string,
    sellerId: string,
    fields: ListingFields,
    photos: PhotoRow[],
  ): Promise<Listing>;
  /** Replaces the photo set wholesale: rows absent from `photos` are deleted. */
  updateListing(
    id: string,
    fields: ListingFields,
    photos: PhotoRow[],
  ): Promise<Listing>;
  /** Removed, it lets go of its photos, which the caller deletes. */
  setListingStatus(id: string, status: ListingStatus): Promise<Listing | null>;
  listBySeller(sellerId: string): Promise<Listing[]>;
  countActiveBySeller(sellerId: string): Promise<number>;

  /** Null when there is no such person. */
  getSellerPage(
    sellerId: string,
    viewerId: string | null,
  ): Promise<SellerPage | null>;

  listSaved(userId: string): Promise<Listing[]>;
  setSaved(userId: string, listingId: string, saved: boolean): Promise<void>;

  /** Records that `userId` asked for the seller's contact on `listingId`. Idempotent. */
  recordEnquiry(userId: string, listingId: string): Promise<void>;
  /** How many listings `userId` has asked about since then. */
  countEnquiriesBy(userId: string, since: Date): Promise<number>;
  hasEnquired(userId: string, listingId: string): Promise<boolean>;
  /** Enquiry counts keyed by listing id, for every listing `sellerId` owns. */
  enquiryCounts(sellerId: string): Promise<Record<string, number>>;

  getReview(reviewerId: string, listingId: string): Promise<Review | null>;
  upsertReview(
    id: string,
    sellerId: string,
    reviewerId: string,
    listingId: string,
    input: ReviewInputParsed,
  ): Promise<Review>;
  reviewsGiven(reviewerId: string): Promise<Review[]>;

  /** Replaces the reporter's own open report on the listing, if there is one. Whether it is a new one. */
  addReport(report: NewReport): Promise<boolean>;
  countReportsBy(reporterId: string, since: Date): Promise<number>;
  /** Every listing with an open report, the longest waiting first, at most 100. */
  openReports(): Promise<ReportedListing[]>;
  /** Closes every open report on the listing. */
  resolveReports(
    listingId: string,
    outcome: "removed" | "dismissed",
  ): Promise<void>;
  /** Removes the listing for good, with the reason its seller is told, and drops its photo rows. */
  takeDown(listingId: string, reason: string): Promise<void>;
  addModLog(entry: ModLogEntry): Promise<void>;
  /**
   * A deleted account: their listings come down with their descriptions and
   * photos, and what they saved, whose contact they asked for and the words
   * of the reports they sent are deleted. The reports themselves stay.
   * Reviews they wrote stay. Answers the photos' storage keys. Idempotent.
   */
  forgetSeller(userId: string): Promise<string[]>;

  close(): Promise<void>;
}

/** Adds the viewer-relative flags every listing response carries. */
export function withViewer(
  listing: Listing,
  viewerId: string | null,
  saved: boolean,
): Listing {
  const { takedownReason, ...shown } = listing;
  if (!viewerId) return shown;
  const isOwner = listing.seller.id === viewerId;
  return {
    ...shown,
    saved,
    isOwner,
    ...(isOwner && takedownReason ? { takedownReason } : {}),
  };
}

/** Counts of 1..5 star reviews; index 0 stays zero so histogram[rating] reads naturally. */
export function histogram(ratings: number[]): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  for (const r of ratings) if (r >= 1 && r <= 5) out[r] += 1;
  return out;
}
