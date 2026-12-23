import { useState } from "react";
import { Heading, StarGlyphs } from "../../../ui";
import { linkStyles } from "../../../ui/Link";
import { tv } from "../../../ui/tv";
import { useApi } from "../api";
import {
  Age,
  Avatar,
  BackLink,
  Empty,
  ListingGrid,
  LoadError,
  NotFound,
  PageSkeleton,
  SellerRating,
  Stars,
  tabStyles,
  useAsync,
  usePageTitle,
} from "../components";
import { Link, paths } from "../router";
import * as marketCopy from "../../../copy/market";
import { fill } from "../../../copy/fillNodes";
import { say } from "../../../copy/fill";

export const sellerStyles = tv({
  slots: {
    // The seller, and the breakdown of their rating beside them: three to two
    // at the listing's breakpoint, but on the profile's 260px floor, not the
    // detail panel's 320, which would take 8px off the name at 900 wide.
    head: "grid min-w-0 items-start gap-x-10 gap-y-6 rail:grid-cols-profile",
    who: "flex min-w-0 items-center gap-4",
    name: "flex min-w-0 flex-col gap-1",
    column: "flex min-w-0 flex-col gap-5",
    // The seller's own words, in plain prose.
    bio: "m-0 max-w-measure font-body text-prose text-ink-2 whitespace-pre-wrap wrap-anywhere",

    // ---- the rating breakdown: a soft bar filled from the left.
    breakdown: "flex min-w-0 flex-col gap-3",
    histogram: "grid grid-cols-meter items-center gap-x-3 gap-y-2",
    bar: "h-2 overflow-hidden rounded-full bg-sunken",
    fill: "block h-full rounded-full bg-ink-2",
    figure: "font-mono text-label text-ink-2 tabular-nums",

    // ---- the reviews, as rows in one soft card
    reviews: "m-0 list-none divide-y divide-line rounded-surface bg-sunken p-0",
    review: "flex flex-col gap-2 px-4 py-3.5",
    between: "flex flex-wrap items-center justify-between gap-2",
    row: "flex flex-wrap items-center gap-3",
    reviewer: "font-body text-prose font-semibold",
    about: "m-0 text-body text-ink-muted",
    prose: "m-0 max-w-measure text-prose whitespace-pre-wrap wrap-anywhere",
  },
});

export default function SellerPage({ id }: { id: string }) {
  const api = useApi();
  const result = useAsync(() => api.getSeller(id), [api, id]);
  const page = result.data;
  usePageTitle(page ? page.seller.displayName : marketCopy.seller);
  const [tab, setTab] = useState<"active" | "sold" | "reviews">("active");
  const styles = sellerStyles();
  const tabs = tabStyles();

  if (result.notFound)
    return (
      <NotFound
        title={marketCopy.noSellerHere}
        text="The link may be old, or the seller may have closed their account."
      />
    );
  if (result.error) {
    return (
      <>
        <BackLink />
        <LoadError
          title={marketCopy.thisSellerCouldNotBeLoaded}
          message={result.error}
          onRetry={result.reload}
        />
      </>
    );
  }
  if (!page)
    return (
      <>
        <BackLink />
        <PageSkeleton />
      </>
    );

  const { seller, stats } = page;
  const total = stats.ratingCount || 1;
  const since = new Date(seller.memberSince).toLocaleDateString("en-IE", {
    month: "short",
    year: "numeric",
  });

  return (
    <>
      <BackLink />
      <section className={styles.head()} aria-labelledby="seller-name">
        <div className={styles.column()}>
          <div className={styles.who()}>
            <Avatar name={seller.displayName} large />
            <div className={styles.name()}>
              <Heading level="page" id="seller-name">
                {seller.displayName}
              </Heading>
              {/* The rating stands under the name. How many are live, sold
                  and reviewed is in the tabs below. */}
              <SellerRating seller={seller} size={12} />
              <p className={styles.about()}>
                {fill(marketCopy.sellerSinceSince, { since })}
                {seller.county
                  ? say(marketCopy.coCounty2, { county: seller.county })
                  : ""}
              </p>
            </div>
          </div>
          {seller.bio && <p className={styles.bio()}>{seller.bio}</p>}
        </div>
        <div className={styles.breakdown()}>
          <Heading level="card" as="h2">
            {marketCopy.ratings}
          </Heading>
          {stats.ratingCount ? (
            <div
              className={styles.histogram()}
              role="table"
              aria-label={marketCopy.starRatingBreakdown}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} role="row" style={{ display: "contents" }}>
                  <span role="cell">
                    <StarGlyphs
                      stars={n}
                      size={10}
                      inked
                      label={say(marketCopy.nStarS, {
                        n,
                        s: n === 1 ? "" : "s",
                      })}
                    />
                  </span>
                  <span className={styles.bar()} role="cell" aria-hidden="true">
                    <span
                      className={styles.fill()}
                      style={{
                        width: `${(stats.ratingHistogram[n] / total) * 100}%`,
                      }}
                    />
                  </span>
                  <span className={styles.figure()} role="cell">
                    {stats.ratingHistogram[n]}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.about()}>
              {fill(marketCopy.noReviewsYetBuyersWhoGet, {
                displayName: seller.displayName,
              })}
            </p>
          )}
        </div>
      </section>

      <div
        className={tabs.list()}
        role="tablist"
        aria-label={marketCopy.sellerHistory}
      >
        {(
          [
            ["active", marketCopy.live, stats.activeCount],
            ["sold", marketCopy.sold, stats.soldCount],
            ["reviews", marketCopy.reviews, stats.ratingCount],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-label={`${label} (${count})`}
            className={tabs.tab()}
            onClick={() => setTab(key)}
          >
            {label} <span className={tabs.count()}>{count}</span>
          </button>
        ))}
      </div>

      {tab === "active" &&
        (page.active.length ? (
          <ListingGrid listings={page.active} hideSeller />
        ) : (
          <Empty title={marketCopy.nothingLiveRightNow2}>
            <p>
              {fill(marketCopy.whenDisplayNameListsSomethingItWill, {
                displayName: seller.displayName,
              })}
            </p>
          </Empty>
        ))}
      {tab === "sold" &&
        (page.sold.length ? (
          <ListingGrid listings={page.sold} showStatus hideSeller />
        ) : (
          <Empty title={marketCopy.noSalesRecordedYet} />
        ))}
      {tab === "reviews" &&
        (page.reviews.length ? (
          <ul className={styles.reviews()} aria-label={marketCopy.reviews}>
            {page.reviews.map((r) => (
              <li key={r.id} className={styles.review()}>
                <div className={styles.between()}>
                  <span className={styles.row()}>
                    <Stars value={r.rating} size={12} />
                    <span className={styles.reviewer()}>
                      {r.reviewer.displayName}
                    </span>
                  </span>
                  <span className={styles.about()}>
                    <Age iso={r.createdAt} prefix="Reviewed" />
                  </span>
                </div>
                <p className={styles.about()}>
                  {marketCopy.about}{" "}
                  <Link
                    to={paths.listing(r.listingId)}
                    className={linkStyles()}
                  >
                    {r.listingTitle}
                  </Link>
                </p>
                {r.comment && <p className={styles.prose()}>{r.comment}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title={marketCopy.noReviewsYet} />
        ))}
    </>
  );
}
