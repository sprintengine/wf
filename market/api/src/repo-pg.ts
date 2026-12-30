import type { TransactionSql } from "postgres";
import type { Db } from "./db.js";
import {
  histogram,
  withViewer,
  type ListingFields,
  type PhotoRow,
  type Repo,
} from "./repo.js";
import {
  LIMITS,
  type Listing,
  type ListingQuery,
  type ListingStatus,
  type ReportReason,
  type Review,
  type SellerPage,
} from "../../shared/types.js";
import type { ReviewInputParsed } from "../../shared/validate.js";

interface ListingRow {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  brand: string | null;
  size_label: string | null;
  year: number | null;
  price_cents: number;
  currency: string;
  county: string;
  town: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
  sold_at: Date | null;
  takedown_reason: string | null;
  display_name: string;
  seller_county: string | null;
  seller_since: Date;
  rating_avg: string | null;
  rating_count: string | number;
  sold_count: string | number;
  saved: boolean;
  total?: string | number;
}

interface PhotoDbRow {
  id: string;
  listing_id: string;
  storage_key: string;
  url: string;
  width: number | null;
  height: number | null;
  position: number;
}

/** The columns of `users` a seller page shows. */
interface SellerRow {
  id: string;
  display_name: string;
  county: string | null;
  bio: string | null;
  created_at: Date;
  suspended_until: Date | null;
}

interface ReportRow {
  id: string;
  listing_id: string;
  reason: string;
  note: string | null;
  reporter_id: string;
  reporter_name: string;
  created_at: Date;
  seller_suspended_until: Date | null;
}

interface StatsRow {
  active_count: string | number;
  sold_count: string | number;
  listing_count: string | number;
  rating_avg: string | null;
  rating_count: string | number;
}

interface ReviewRow {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_photo: string | null;
  rating: number;
  comment: string | null;
  reviewer_id: string;
  reviewer_name: string;
  created_at: Date;
}

const iso = (d: Date) => d.toISOString();
const num = (v: string | number | null | undefined) =>
  v == null ? 0 : Number(v);
const avg = (v: string | null | undefined) => (v == null ? null : Number(v));

/** A suspension still running, or null. */
const suspension = (until: Date | null) =>
  until && until.getTime() > Date.now() ? iso(until) : null;

function toReview(r: ReviewRow): Review {
  return {
    id: r.id,
    listingId: r.listing_id,
    listingTitle: r.listing_title,
    listingPhoto: r.listing_photo,
    rating: r.rating,
    comment: r.comment,
    reviewer: { id: r.reviewer_id, displayName: r.reviewer_name },
    createdAt: iso(r.created_at),
  };
}

function toListing(
  r: ListingRow,
  photos: PhotoDbRow[],
  viewerId: string | null,
): Listing {
  const listing: Listing = {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category as Listing["category"],
    condition: r.condition as Listing["condition"],
    brand: r.brand,
    sizeLabel: r.size_label,
    year: r.year,
    priceCents: r.price_cents,
    currency: r.currency as Listing["currency"],
    county: r.county as Listing["county"],
    town: r.town,
    status: r.status as ListingStatus,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    soldAt: r.sold_at ? iso(r.sold_at) : null,
    photos: photos.map((p) => ({
      id: p.id,
      url: p.url,
      width: p.width,
      height: p.height,
    })),
    seller: {
      id: r.seller_id,
      displayName: r.display_name,
      county: r.seller_county as Listing["seller"]["county"],
      memberSince: iso(r.seller_since),
      ratingAvg: avg(r.rating_avg),
      ratingCount: num(r.rating_count),
      soldCount: num(r.sold_count),
    },
    takedownReason: r.takedown_reason ?? undefined,
  };
  return withViewer(listing, viewerId, r.saved);
}

export function pgRepo(sql: Db): Repo {
  const savedFlag = (viewerId: string | null) =>
    viewerId
      ? sql`exists (select 1 from market_saved s where s.user_id = ${viewerId} and s.listing_id = l.id)`
      : sql`false`;

  const select = (viewerId: string | null) => sql`
    select l.*, p.display_name, p.county as seller_county, p.created_at as seller_since,
           st.rating_avg, st.rating_count, st.sold_count,
           ${savedFlag(viewerId)} as saved`;

  const from = sql`
    from market_listings l
    join users p on p.id = l.seller_id
    left join market_seller_stats st on st.user_id = l.seller_id`;

  // `p` is the seller, as `from` joins them.
  const standing = sql`(p.suspended_until is null or p.suspended_until <= now())`;

  const reviewSelect = sql`
    select r.id, r.listing_id, l.title as listing_title, r.rating, r.comment,
           r.reviewer_id, rp.display_name as reviewer_name, r.created_at,
           (select ph.url from market_listing_photos ph
            where ph.listing_id = r.listing_id
            order by ph.position, ph.created_at limit 1) as listing_photo
    from market_reviews r
    join market_listings l on l.id = r.listing_id
    join users rp on rp.id = r.reviewer_id`;

  async function photosFor(ids: string[]): Promise<Map<string, PhotoDbRow[]>> {
    const map = new Map<string, PhotoDbRow[]>();
    if (!ids.length) return map;
    const rows = await sql<PhotoDbRow[]>`
      select * from market_listing_photos where listing_id in ${sql(ids)} order by position, created_at`;
    for (const row of rows) {
      const list = map.get(row.listing_id) ?? [];
      list.push(row);
      map.set(row.listing_id, list);
    }
    return map;
  }

  async function hydrate(
    rows: ListingRow[],
    viewerId: string | null,
  ): Promise<Listing[]> {
    const photos = await photosFor(rows.map((r) => r.id));
    return rows.map((r) => toListing(r, photos.get(r.id) ?? [], viewerId));
  }

  async function one(
    id: string,
    viewerId: string | null,
  ): Promise<Listing | null> {
    const rows = await sql<
      ListingRow[]
    >`${select(viewerId)} ${from} where l.id = ${id}`;
    if (!rows.length) return null;
    return (await hydrate(rows, viewerId))[0];
  }

  async function replacePhotos(
    tx: TransactionSql,
    listingId: string,
    photos: PhotoRow[],
  ) {
    const keep = photos.map((p) => p.id);
    await tx`delete from market_listing_photos where listing_id = ${listingId}
             and id not in ${keep.length ? tx(keep) : tx([""])}`;
    for (const p of photos) {
      await tx`
        insert into market_listing_photos (id, listing_id, storage_key, url, width, height, position)
        values (${p.id}, ${listingId}, ${p.storageKey}, ${p.url}, ${p.width}, ${p.height}, ${p.position})
        on conflict (id) do update set position = excluded.position`;
    }
  }

  const fieldColumns = (f: ListingFields) => ({
    title: f.title,
    description: f.description,
    category: f.category,
    condition: f.condition,
    brand: f.brand ?? null,
    size_label: f.sizeLabel ?? null,
    year: f.year ?? null,
    price_cents: f.priceCents,
    currency: f.currency,
    county: f.county,
    town: f.town ?? null,
  });

  return {
    async listListings(query: ListingQuery, viewerId) {
      const pageSize = LIMITS.pageSize;
      const q = query.q?.trim();
      const like = q ? `%${q}%` : null;
      const order =
        query.sort === "price-asc"
          ? sql`order by l.price_cents asc, l.created_at desc, l.id`
          : query.sort === "price-desc"
            ? sql`order by l.price_cents desc, l.created_at desc, l.id`
            : sql`order by l.created_at desc, l.id`;
      const rows = await sql<ListingRow[]>`
        ${select(viewerId)}, count(*) over() as total
        ${from}
        where l.status = 'active' and ${standing}
        ${query.category ? sql`and l.category = ${query.category}` : sql``}
        ${query.county ? sql`and l.county = ${query.county}` : sql``}
        ${query.condition ? sql`and l.condition = ${query.condition}` : sql``}
        ${query.minPriceCents != null ? sql`and l.price_cents >= ${query.minPriceCents}` : sql``}
        ${query.maxPriceCents != null ? sql`and l.price_cents <= ${query.maxPriceCents}` : sql``}
        ${
          q
            ? sql`and (
                to_tsvector('english', l.title || ' ' || coalesce(l.brand, '') || ' ' || l.description)
                  @@ websearch_to_tsquery('english', ${q})
                or l.title ilike ${like} or l.brand ilike ${like})`
            : sql``
        }
        ${order}
        limit ${pageSize} offset ${(query.page - 1) * pageSize}`;
      const total = rows.length ? Number(rows[0].total) : 0;
      return {
        items: await hydrate(rows, viewerId),
        page: query.page,
        pageSize,
        total,
      };
    },

    getListing: one,

    async listingPhotos(id) {
      const rows = await sql<PhotoDbRow[]>`
        select * from market_listing_photos where listing_id = ${id} order by position, created_at`;
      return rows.map((p) => ({
        id: p.id,
        storageKey: p.storage_key,
        url: p.url,
        width: p.width,
        height: p.height,
        position: p.position,
      }));
    },

    async createListing(id, sellerId, fields, photos) {
      await sql.begin(async (tx) => {
        await tx`insert into market_listings ${tx({ id, seller_id: sellerId, ...fieldColumns(fields) })}`;
        await replacePhotos(tx, id, photos);
      });
      return (await one(id, sellerId))!;
    },

    async updateListing(id, fields, photos) {
      await sql.begin(async (tx) => {
        await tx`update market_listings set ${tx({ ...fieldColumns(fields), updated_at: new Date() })}
                 where id = ${id}`;
        await replacePhotos(tx, id, photos);
      });
      return (await one(id, null))!;
    },

    async setListingStatus(id, status) {
      const rows = await sql`
        update market_listings
        set status = ${status}, updated_at = now(),
            sold_at = case when ${status} = 'sold' then now() else null end
        where id = ${id} returning id`;
      if (!rows.length) return null;
      return one(id, null);
    },

    async listBySeller(sellerId) {
      const rows = await sql<ListingRow[]>`
        ${select(sellerId)} ${from}
        where l.seller_id = ${sellerId}
          and (l.status <> 'removed' or l.takedown_reason is not null)
        order by l.created_at desc`;
      return hydrate(rows, sellerId);
    },

    async countActiveBySeller(sellerId) {
      const [row] = await sql<{ n: string }[]>`
        select count(*)::text as n from market_listings where seller_id = ${sellerId} and status = 'active'`;
      return Number(row.n);
    },

    async getSellerPage(sellerId, viewerId): Promise<SellerPage | null> {
      const sellers = await sql<SellerRow[]>`
        select id, display_name, county, bio, created_at, suspended_until from users where id = ${sellerId}`;
      if (!sellers.length) return null;
      const p = sellers[0];
      const [stats] = await sql<
        StatsRow[]
      >`select * from market_seller_stats where user_id = ${sellerId}`;
      const [active, sold, reviews, ratings] = await Promise.all([
        sql<ListingRow[]>`${select(viewerId)} ${from}
          where l.seller_id = ${sellerId} and l.status = 'active' and ${standing} order by l.created_at desc`,
        sql<ListingRow[]>`${select(viewerId)} ${from}
          where l.seller_id = ${sellerId} and l.status = 'sold' order by l.sold_at desc nulls last limit 24`,
        sql<
          ReviewRow[]
        >`${reviewSelect} where r.seller_id = ${sellerId} order by r.created_at desc limit 50`,
        sql<
          { rating: number }[]
        >`select rating from market_reviews where seller_id = ${sellerId}`,
      ]);
      return {
        seller: {
          id: p.id,
          displayName: p.display_name,
          county: p.county as Listing["seller"]["county"],
          memberSince: iso(p.created_at),
          ratingAvg: avg(stats?.rating_avg),
          ratingCount: num(stats?.rating_count),
          soldCount: num(stats?.sold_count),
          bio: p.bio,
        },
        stats: {
          activeCount: suspension(p.suspended_until)
            ? 0
            : num(stats?.active_count),
          soldCount: num(stats?.sold_count),
          listingCount: num(stats?.listing_count),
          ratingAvg: avg(stats?.rating_avg),
          ratingCount: num(stats?.rating_count),
          ratingHistogram: histogram(ratings.map((r) => r.rating)),
        },
        active: await hydrate(active, viewerId),
        sold: await hydrate(sold, viewerId),
        reviews: reviews.map(toReview),
      };
    },

    async listSaved(userId) {
      const rows = await sql<ListingRow[]>`
        ${select(userId)} ${from}
        join market_saved s on s.listing_id = l.id and s.user_id = ${userId}
        where l.status <> 'removed' and ${standing}
        order by s.created_at desc`;
      return hydrate(rows, userId);
    },

    async setSaved(userId, listingId, saved) {
      if (saved) {
        await sql`insert into market_saved (user_id, listing_id) values (${userId}, ${listingId})
                  on conflict do nothing`;
      } else {
        await sql`delete from market_saved where user_id = ${userId} and listing_id = ${listingId}`;
      }
    },

    async recordEnquiry(userId, listingId) {
      await sql`insert into market_contact_reveals (user_id, listing_id) values (${userId}, ${listingId})
                on conflict do nothing`;
    },

    async countEnquiriesBy(userId, since) {
      const [row] = await sql<{ n: string }[]>`
        select count(*)::text as n from market_contact_reveals
        where user_id = ${userId} and created_at >= ${since}`;
      return Number(row.n);
    },

    async hasEnquired(userId, listingId) {
      const rows = await sql`select 1 from market_contact_reveals
                             where user_id = ${userId} and listing_id = ${listingId}`;
      return rows.length > 0;
    },

    async enquiryCounts(sellerId) {
      const rows = await sql<{ listing_id: string; n: string }[]>`
        select c.listing_id, count(*)::text as n
        from market_contact_reveals c join market_listings l on l.id = c.listing_id
        where l.seller_id = ${sellerId} group by c.listing_id`;
      return Object.fromEntries(rows.map((r) => [r.listing_id, Number(r.n)]));
    },

    async getReview(reviewerId, listingId) {
      const rows = await sql<ReviewRow[]>`${reviewSelect}
        where r.reviewer_id = ${reviewerId} and r.listing_id = ${listingId}`;
      return rows.length ? toReview(rows[0]) : null;
    },

    async upsertReview(
      id,
      sellerId,
      reviewerId,
      listingId,
      input: ReviewInputParsed,
    ) {
      await sql`
        insert into market_reviews (id, seller_id, reviewer_id, listing_id, rating, comment)
        values (${id}, ${sellerId}, ${reviewerId}, ${listingId}, ${input.rating}, ${input.comment ?? null})
        on conflict (reviewer_id, listing_id) do update set
          rating = excluded.rating, comment = excluded.comment, updated_at = now()`;
      const rows = await sql<ReviewRow[]>`${reviewSelect}
        where r.reviewer_id = ${reviewerId} and r.listing_id = ${listingId}`;
      return toReview(rows[0]);
    },

    async reviewsGiven(reviewerId) {
      const rows = await sql<ReviewRow[]>`${reviewSelect}
        where r.reviewer_id = ${reviewerId} order by r.created_at desc`;
      return rows.map(toReview);
    },

    async addReport(report) {
      await sql`
        insert into market_reports (id, listing_id, reporter_id, reason, note)
        values (${report.id}, ${report.listingId}, ${report.reporterId}, ${report.reason}, ${report.note})
        on conflict (listing_id, reporter_id) where resolved_at is null
        do update set reason = excluded.reason, note = excluded.note`;
    },

    async countReportsBy(reporterId, since) {
      const [row] = await sql<{ n: string }[]>`
        select count(*)::text as n from market_reports
        where reporter_id = ${reporterId} and created_at >= ${since}`;
      return Number(row.n);
    },

    async openReports() {
      const reports = await sql<ReportRow[]>`
        select r.id, r.listing_id, r.reason, r.note, r.reporter_id, r.created_at,
               rp.display_name as reporter_name,
               p.suspended_until as seller_suspended_until
        from market_reports r
        join users rp on rp.id = r.reporter_id
        join market_listings l on l.id = r.listing_id
        join users p on p.id = l.seller_id
        where r.resolved_at is null and r.listing_id in (
          select listing_id from market_reports where resolved_at is null
          group by listing_id order by min(created_at), listing_id limit 100)
        order by r.created_at, r.id`;
      const byListing = new Map<string, ReportRow[]>();
      for (const row of reports)
        byListing.set(row.listing_id, [
          ...(byListing.get(row.listing_id) ?? []),
          row,
        ]);
      if (!byListing.size) return [];
      const rows = await sql<
        ListingRow[]
      >`${select(null)} ${from} where l.id in ${sql([...byListing.keys()])}`;
      const listings = new Map(
        (await hydrate(rows, null)).map((l) => [l.id, l]),
      );
      return [...byListing].map(([id, rs]) => ({
        listing: listings.get(id)!,
        reports: rs.map((r) => ({
          id: r.id,
          reason: r.reason as ReportReason,
          note: r.note,
          reporter: { id: r.reporter_id, displayName: r.reporter_name },
          createdAt: iso(r.created_at),
        })),
        sellerSuspendedUntil: suspension(rs[0].seller_suspended_until),
      }));
    },

    async resolveReports(listingId, outcome) {
      await sql`update market_reports set resolved_at = now(), outcome = ${outcome}
                where listing_id = ${listingId} and resolved_at is null`;
    },

    async takeDown(listingId, reason) {
      await sql.begin(async (tx) => {
        await tx`update market_listings
                 set status = 'removed', takedown_reason = ${reason},
                     updated_at = now(), sold_at = null
                 where id = ${listingId}`;
        await tx`delete from market_listing_photos where listing_id = ${listingId}`;
      });
    },

    async addModLog(entry) {
      await sql`
        insert into market_mod_log (id, actor_id, action, target_type, target_id, reason)
        values (${entry.id}, ${entry.actorId}, ${entry.action}, ${entry.targetType}, ${entry.targetId}, ${entry.reason})`;
    },

    async forgetSeller(userId) {
      return sql.begin(async (tx) => {
        await tx`delete from market_saved where user_id = ${userId}`;
        await tx`delete from market_contact_reveals where user_id = ${userId}`;
        await tx`update market_reports set note = null where reporter_id = ${userId}`;
        await tx`
          update market_listings
          set status = 'removed', description = '', town = null, updated_at = now()
          where seller_id = ${userId}`;
        const photos = await tx<{ storage_key: string }[]>`
          delete from market_listing_photos p using market_listings l
          where l.id = p.listing_id and l.seller_id = ${userId}
          returning p.storage_key`;
        return photos.map((p) => p.storage_key);
      });
    },

    async close() {
      await sql.end({ timeout: 5 });
    },
  };
}
