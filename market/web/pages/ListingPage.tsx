import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Share2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Heading, Pressable, Tag } from "../../../ui";
import { buttonStyles } from "../../../ui/Button";
import { cardStyles } from "../../../ui/Card";
import { linkStyles } from "../../../ui/Link";
import { RING, tv } from "../../../ui/tv";
import { ApiRequestError, useApi } from "../api";
import { useMarketAuth } from "../auth";
import {
  Avatar,
  BackLink,
  ConfirmDialog,
  Field,
  LoadError,
  MoreGear,
  NotFound,
  Notice,
  PageSkeleton,
  Price,
  RatingPicker,
  SaveButton,
  SellerRating,
  TextArea,
  categoryLabel,
  conditionLabel,
  errorMessage,
  useAsync,
  usePageTitle,
} from "../components";
import { Link, navigate, paths } from "../router";
import type {
  Listing,
  ReviewEligibility,
  SellerContact,
} from "../../shared/types";
import { relativeAge, whatsappNumber } from "../../shared/validate";
import { ReportDialog } from "./ReportDialog";

export const listingStyles = tv({
  slots: {
    // Two columns where there is room for them: what is being read, and the
    // ad that stands beside it. Under the rail's breakpoint the placement
    // falls away and the three children stack in the order they are written,
    // which puts the ad between the photographs and the particulars.
    detail:
      "grid items-start gap-x-8 gap-y-8 rail:grid-cols-detail max-wide:gap-y-6",
    gallery: "min-w-0 rail:col-start-1 rail:row-start-1",
    body: "flex min-w-0 flex-col gap-8 rail:col-start-1 rail:row-start-2",
    // The ad spans both rows and stays in view while the body scrolls under
    // it, a little way off the top of the window.
    aside: [
      "flex min-w-0 flex-col gap-6",
      "rail:col-start-2 rail:row-start-1 rail:row-span-2 rail:sticky rail:top-6",
    ],

    // ---- the photographs
    // On the soft ground, cut to a card's corner, and never cropped.
    frame: [
      "relative grid aspect-4/3 max-h-180 w-full place-items-center overflow-hidden",
      "rounded-surface bg-sunken text-ink-muted",
    ],
    // With no photo there is nothing to show large: a band that says so, and
    // the price is in sight under it.
    noFrame:
      "grid place-items-center rounded-surface bg-sunken px-4 py-8 text-ink-muted",
    // Contained, not cropped: a board photographed end-on is the whole point.
    photo: "block size-full object-contain",
    noPhoto: "flex min-w-0 flex-col items-center gap-2 text-body",
    // Over the photograph, so it carries the deeper shadow a marker has.
    nav: "absolute top-1/2 -translate-y-1/2 shadow-marker",
    count: "absolute right-3 bottom-3",
    thumbs: "-mx-1 mt-2 flex gap-2 overflow-x-auto scrollbar-none p-1",
    /*
     * A thumbnail is the picture itself, pressed (ui/Pressable). It is 76 by 57, four to three like the
     * picture it stands for, which is well past the coarse-pointer minimum,
     * so it asks for none. It takes a control's corner, the picture cut to it,
     * and the ring follows the corner. The chosen one is outlined in ink as
     * well as brought forward: an opacity on its own is not a state a reader
     * can name.
     * The fill is named again under the pointer so that the site reset's
     * `button:enabled:hover` does not lay its wash over it.
     */
    thumb: [
      "w-19 shrink-0 overflow-hidden rounded-control bg-sunken",
      "aspect-4/3 opacity-65 transition-opacity duration-fast",
      "not-disabled:hover:bg-sunken not-disabled:hover:opacity-100",
      "focus-visible:opacity-100",
      // The focus ring takes the chosen one's place while it is there.
      "aria-pressed:opacity-100 aria-pressed:not-focus-visible:outline-2",
      "aria-pressed:not-focus-visible:outline-offset-1 aria-pressed:not-focus-visible:outline-ink",
    ],
    thumbImage: "block size-full object-cover",

    // ---- the ad
    // The one card on the page, for what matters.
    ad: "flex min-w-0 flex-col gap-5",
    stack: "flex min-w-0 flex-col gap-4",
    tight: "flex min-w-0 flex-col gap-1",
    tagRow: "flex flex-wrap items-center gap-x-2 gap-y-1",
    actions: "flex items-center gap-2",
    // Its flag on the column's edge, its target reaching out past it.
    report: "-ml-3",
    // What cannot be undone stands apart from what can.
    last: "ml-auto",
    /*
     * The action takes whatever the row has left after the controls beside it,
     * and on a phone that is less than its words: they wrap onto a second line
     * inside the same height, at the tighter leading that lets two fit, rather
     * than pushing the share button out past the edge of the panel.
     */
    fill: "min-w-0 grow shrink text-center leading-tight whitespace-normal",
    formActions: "flex flex-wrap items-center gap-x-3 gap-y-2",
    // The ways to reach the seller, once asked for: under a hairline in the card.
    contact: "grid gap-3 border-0 border-t border-line pt-4",
    contactRow:
      "inline-flex items-center gap-2 font-mono text-body wrap-anywhere",

    // ---- the seller, in the same column
    seller: [
      "group flex min-w-0 items-center gap-3 rounded-control py-1 text-ink no-underline",
      RING,
    ],
    sellerName:
      "font-body text-prose font-semibold decoration-1 underline-offset-3 group-hover:underline",
    // It leans towards the page it opens, unless movement has been declined.
    chevron: [
      "ml-auto shrink-0 text-ink-muted transition-transform duration-fast",
      "group-hover:translate-x-1 motion-reduce:transition-none",
    ],

    // ---- the body, and the review form under it
    section: "flex min-w-0 flex-col gap-4",
    // The particulars, as rows in one soft card: the name on the left, the
    // value set right, a hairline between rows inside the card. The list is
    // the marketplace's own because a seller types the values, and a long one
    // has to wrap, which the end of the kit's Row does not.
    specs: "m-0 divide-y divide-line rounded-surface bg-sunken px-4",
    spec: "flex min-w-0 items-baseline justify-between gap-4 py-3",
    term: "shrink-0 font-body text-prose text-ink-2",
    value:
      "m-0 min-w-0 text-right font-body text-prose font-semibold wrap-anywhere",
    form: "grid gap-5",

    // ---- the words
    title:
      "m-0 min-w-0 font-body text-big-sm text-balance wrap-anywhere text-ink wide:text-big",
    // In the ad on a phone, where the head has no room to say it.
    whereToo: "wide:hidden",
    // Beside the name where there is room for both, as a spot's county is.
    where:
      "ml-2 hidden self-end pb-1 font-body text-prose whitespace-nowrap text-ink-muted wide:inline",
    meta: "m-0 font-body text-body text-ink-muted",
    quiet: "m-0 text-body text-ink-muted",
    muted: "m-0 text-ink-muted",
    // A line of paragraph that carries nothing but a mark of its own.
    bare: "m-0",
    prose: "m-0 max-w-measure text-prose whitespace-pre-wrap wrap-anywhere",
  },
  variants: {
    /** Which edge of the photograph a step through it sits on. */
    side: {
      prev: { nav: "left-3" },
      next: { nav: "right-3" },
    },
  },
});

export default function ListingPage({ id }: { id: string }) {
  const api = useApi();
  const auth = useMarketAuth();
  const result = useAsync(() => api.getListing(id), [api, id, auth.userId]);
  const listing = result.data;
  // Bumped when the buyer reveals the seller's contact details: that is what
  // makes them eligible to review, so the review section asks again.
  const [contactShown, setContactShown] = useState(0);
  usePageTitle(listing ? listing.title : "Listing");
  const styles = listingStyles();

  if (result.notFound)
    return (
      <NotFound
        title="This listing has gone"
        text="It may have sold, or the seller took it down. There is more gear in the listings."
      />
    );
  if (result.error) {
    return (
      <>
        <BackLink />
        <LoadError
          title="This listing could not be loaded"
          message={result.error}
          onRetry={result.reload}
        />
      </>
    );
  }
  if (!listing)
    return (
      <>
        <BackLink />
        <PageSkeleton />
      </>
    );

  const where = listing.town
    ? `${listing.town}, Co. ${listing.county}`
    : `Co. ${listing.county}`;
  const specs: [string, string | number | null][] = [
    ["Category", categoryLabel(listing.category)],
    ["Condition", conditionLabel(listing.condition)],
    ["Brand", listing.brand],
    ["Size", listing.sizeLabel],
    ["Year", listing.year],
    ["Location", where],
  ];

  return (
    <>
      <BackLink>
        <h1 className={styles.title()} id="listing-title">
          {listing.title}
        </h1>
        <span className={styles.where()}>{where}</span>
      </BackLink>
      <article className={styles.detail()}>
        <div className={styles.gallery()}>
          <Gallery listing={listing} />
        </div>
        <Aside
          listing={listing}
          onChange={(l) => result.setData(l)}
          onContactShown={() => setContactShown((n) => n + 1)}
        />
        <div className={styles.body()}>
          <section
            className={styles.section()}
            aria-labelledby="listing-details"
          >
            <Heading id="listing-details">Details</Heading>
            <dl className={styles.specs()}>
              {specs.map(
                ([label, value]) =>
                  value != null &&
                  value !== "" && (
                    <div className={styles.spec()} key={label}>
                      <dt className={styles.term()}>{label}</dt>
                      <dd className={styles.value()}>{value}</dd>
                    </div>
                  ),
              )}
            </dl>
          </section>
          <section
            className={styles.section()}
            aria-labelledby="listing-description"
          >
            <Heading id="listing-description">Description</Heading>
            <p className={styles.prose()}>{listing.description}</p>
          </section>
          {auth.signedIn && !listing.isOwner && (
            <ReviewSection listing={listing} contactShown={contactShown} />
          )}
        </div>
      </article>
      {!listing.isOwner && (
        <MoreGear
          title={listing.status === "active" ? "More gear" : "Still for sale"}
          category={listing.category}
          not={[listing.id]}
        />
      )}
    </>
  );
}

function Gallery({ listing }: { listing: Listing }) {
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [listing.id]);
  const count = listing.photos.length;
  const photo = listing.photos[index];
  const step = (delta: number) => setIndex((i) => (i + delta + count) % count);
  const styles = listingStyles();
  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="Photos"
      onKeyDown={(e) => {
        if (count < 2) return;
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <div className={photo ? styles.frame() : styles.noFrame()}>
        {photo ? (
          <img
            className={styles.photo()}
            src={photo.url}
            alt={`${listing.title}, photo ${index + 1} of ${count}`}
            width={photo.width ?? undefined}
            height={photo.height ?? undefined}
          />
        ) : (
          <div className={styles.noPhoto()}>
            <ImageIcon size={32} strokeWidth={1.25} aria-hidden="true" />
            <span>The seller has not added photos</span>
          </div>
        )}
        {count > 1 && (
          <>
            <Button
              variant="outline"
              icon
              className={listingStyles({ side: "prev" }).nav()}
              aria-label="Previous photo"
              onClick={() => step(-1)}
            >
              <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              icon
              className={listingStyles({ side: "next" }).nav()}
              aria-label="Next photo"
              onClick={() => step(1)}
            >
              <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </Button>
            <Tag tone="glass" className={styles.count()} aria-hidden="true">
              {index + 1} / {count}
            </Tag>
          </>
        )}
      </div>
      {count > 1 && (
        <div className={styles.thumbs()}>
          {listing.photos.map((p, i) => (
            <Pressable
              key={p.id}
              className={styles.thumb()}
              aria-pressed={i === index}
              aria-label={`Photo ${i + 1} of ${count}`}
              onClick={() => setIndex(i)}
            >
              <img
                className={styles.thumbImage()}
                src={p.url}
                alt=""
                loading="lazy"
              />
            </Pressable>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * S4, the sign-in gate. The action is offered to everybody and says what it
 * does; pressing it while signed out opens sign-in and does nothing else, so
 * nobody is asked to sign in before they are told what for. Exported because
 * there is no DOM under the unit tests: this is what a press comes to.
 */
export function gated(
  auth: { signedIn: boolean; signIn: () => void },
  act: () => Promise<void>,
): Promise<void> {
  if (!auth.signedIn) {
    auth.signIn();
    return Promise.resolve();
  }
  return act();
}

export function Aside({
  listing,
  onChange,
  onContactShown,
}: {
  listing: Listing;
  onChange: (l: Listing) => void;
  onContactShown?: () => void;
}) {
  const api = useApi();
  const auth = useMarketAuth();
  const [contact, setContact] = useState<SellerContact | null>(null);
  const [contactBusy, setContactBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState("");
  const styles = listingStyles();

  useEffect(() => setContact(null), [listing.id]);

  const reveal = () =>
    gated(auth, async () => {
      setContactBusy(true);
      setError("");
      try {
        setContact(await api.getContact(listing.id));
        onContactShown?.();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setContactBusy(false);
      }
    });

  const toggleSave = () =>
    gated(auth, async () => {
      setSaveBusy(true);
      try {
        const next = !listing.saved;
        await api.setSaved(listing.id, next);
        onChange({ ...listing, saved: next });
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaveBusy(false);
      }
    });

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [shared, setShared] = useState(false);

  const share = async () => {
    const data = { title: listing.title, url: window.location.href };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(data.url);
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      // Dismissing the share sheet rejects; there is nothing to report.
    }
  };

  const setStatus = async (status: Listing["status"]) => {
    setStatusBusy(true);
    setError("");
    try {
      const updated = await api.setStatus(listing.id, status);
      if (status === "removed") navigate(paths.me());
      else onChange(updated);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setStatusBusy(false);
      setConfirmRemove(false);
    }
  };

  const where = listing.town
    ? `${listing.town}, Co. ${listing.county}`
    : `Co. ${listing.county}`;
  const shareButton = (
    <Button
      variant="outline"
      icon
      size="lg"
      aria-label={shared ? "Link copied" : "Share this listing"}
      title={shared ? "Link copied" : "Share"}
      onClick={share}
    >
      {shared ? (
        <Check size={18} aria-hidden="true" />
      ) : (
        <Share2 size={18} aria-hidden="true" />
      )}
    </Button>
  );

  return (
    <aside className={styles.aside()}>
      <section
        className={cardStyles({ className: styles.ad() })}
        aria-labelledby="listing-title"
      >
        <div className={styles.stack()}>
          {/* The category and the condition are rows of the particulars, so
              only a listing that is no longer for sale has a line here. */}
          {listing.status !== "active" && (
            <div className={styles.tagRow()}>
              <Tag tone="off">
                {listing.status === "sold" ? "Sold" : "Removed"}
              </Tag>
            </div>
          )}
          <div className={styles.tight()}>
            <p className={styles.bare()}>
              <Price
                listing={listing}
                size="lg"
                strike={listing.status === "sold"}
              />
            </p>
            <p className={styles.meta()}>
              <span className={styles.whereToo()}>{where} · </span>Listed{" "}
              {relativeAge(listing.createdAt)}
            </p>
          </div>
        </div>

        {listing.takedownReason ? (
          <Notice level="warn" title="The site’s team took this listing down">
            {listing.takedownReason}
          </Notice>
        ) : listing.isOwner ? (
          <div className={styles.stack()}>
            <div className={styles.actions()}>
              <Link
                to={paths.edit(listing.id)}
                className={buttonStyles({
                  variant: "primary",
                  size: "lg",
                  className: styles.fill(),
                })}
              >
                <Pencil size={16} strokeWidth={1.5} aria-hidden="true" /> Edit
                listing
              </Link>
              {shareButton}
            </div>
            <div className={styles.formActions()}>
              {listing.status === "active" ? (
                <Button
                  variant="soft"
                  disabled={statusBusy}
                  onClick={() => setStatus("sold")}
                >
                  Mark as sold
                </Button>
              ) : (
                <Button
                  variant="soft"
                  disabled={statusBusy}
                  onClick={() => setStatus("active")}
                >
                  Relist
                </Button>
              )}
              <Button
                variant="quiet"
                className={styles.last()}
                disabled={statusBusy}
                onClick={() => setConfirmRemove(true)}
              >
                Remove listing
              </Button>
            </div>
          </div>
        ) : listing.status !== "active" ? (
          <Notice title={`This item has been ${listing.status}`}>
            The seller may have other gear listed.
          </Notice>
        ) : contact ? (
          <div className={styles.contact()} aria-live="polite">
            <Heading level="card" as="h2">
              Contact {contact.displayName}
            </Heading>
            {contact.whatsapp && contact.phone && (
              <a
                className={buttonStyles({ variant: "primary", size: "lg" })}
                href={`https://wa.me/${whatsappNumber(contact.phone)}?text=${encodeURIComponent(`Hi, I'm interested in your wingfoil.ie listing: ${listing.title}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                WhatsApp
              </a>
            )}
            {contact.phone && (
              <a
                className={linkStyles({ className: styles.contactRow() })}
                href={`tel:${contact.phone}`}
              >
                <Phone size={16} strokeWidth={1.5} aria-hidden="true" />{" "}
                {contact.phone}
              </a>
            )}
            {contact.email && (
              <a
                className={linkStyles({ className: styles.contactRow() })}
                href={`mailto:${contact.email}?subject=${encodeURIComponent(`wingfoil.ie: ${listing.title}`)}`}
              >
                <Mail size={16} strokeWidth={1.5} aria-hidden="true" />{" "}
                {contact.email}
              </a>
            )}
          </div>
        ) : (
          <div className={styles.actions()}>
            <Button
              variant="primary"
              size="lg"
              className={styles.fill()}
              disabled={contactBusy || auth.provider === "none"}
              onClick={reveal}
            >
              {/* Short enough to stay on one line beside Save and Share on a
                  phone: the view's one filled action, never in two halves. */}
              {contactBusy
                ? "Fetching…"
                : auth.signedIn
                  ? "Contact seller"
                  : "Sign in to contact"}
            </Button>
            <SaveButton
              saved={Boolean(listing.saved)}
              busy={saveBusy}
              disabled={auth.provider === "none"}
              onToggle={toggleSave}
            />
            {shareButton}
          </div>
        )}
        {contact && !listing.isOwner && (
          <div className={styles.actions()}>
            <SaveButton
              saved={Boolean(listing.saved)}
              busy={saveBusy}
              disabled={auth.provider === "none"}
              onToggle={toggleSave}
            />
            {shareButton}
          </div>
        )}
        {auth.provider === "none" && !listing.isOwner && (
          <p className={styles.quiet()}>
            Sign-in is not available on this version of the site, so contact
            details are hidden.
          </p>
        )}
        {error && <Notice level="warn" alert title={error} />}
      </section>

      {/* The face, the name and the rating say whose row this is, so the
          section is named for a screen reader only. */}
      <section className={styles.section()} aria-label="Seller">
        <Link to={paths.seller(listing.seller.id)} className={styles.seller()}>
          <Avatar name={listing.seller.displayName} />
          <span className={styles.tight()}>
            <span className={styles.sellerName()}>
              {listing.seller.displayName}
            </span>
            <SellerRating seller={listing.seller} />
          </span>
          <ChevronRight
            size={18}
            strokeWidth={1.5}
            className={styles.chevron()}
            aria-hidden="true"
          />
        </Link>
        <p className={styles.meta()}>
          {listing.seller.soldCount} sold · Since{" "}
          {/* The month as well as the year, as the seller's own page says it. */}
          {new Date(listing.seller.memberSince).toLocaleDateString("en-IE", {
            month: "short",
            year: "numeric",
          })}
          {listing.seller.county ? ` · Co. ${listing.seller.county}` : ""}
        </p>
      </section>

      {!listing.isOwner && listing.status === "active" && (
        <aside aria-label="Buying safely">
          <Notice title="Meet somewhere public">
            See the gear before you pay, and never send a deposit to hold it.
          </Notice>
        </aside>
      )}

      {!listing.isOwner && auth.provider !== "none" && (
        <div className={styles.actions()}>
          <Button
            variant="quiet"
            size="sm"
            className={styles.report()}
            onClick={() =>
              gated(auth, async () => {
                setReporting(true);
              })
            }
          >
            <Flag size={14} strokeWidth={1.5} aria-hidden="true" /> Report this
            listing
          </Button>
        </div>
      )}
      <ReportDialog
        open={reporting}
        onReport={(input) => api.report(listing.id, input)}
        onClose={() => setReporting(false)}
      />

      <ConfirmDialog
        open={confirmRemove}
        title="Remove this listing?"
        confirmLabel="Remove listing"
        busy={statusBusy}
        onConfirm={() => setStatus("removed")}
        onCancel={() => setConfirmRemove(false)}
      >
        It will disappear from the marketplace and its photos will be deleted.
        This cannot be undone.
      </ConfirmDialog>
    </aside>
  );
}

function ReviewSection({
  listing,
  contactShown,
}: {
  listing: Listing;
  contactShown: number;
}) {
  const api = useApi();
  const state = useAsync(
    () => api.reviewEligibility(listing.id),
    [api, listing.id, contactShown],
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const styles = listingStyles();

  useEffect(() => {
    if (state.data?.existing) {
      setRating(state.data.existing.rating);
      setComment(state.data.existing.comment ?? "");
    }
  }, [state.data]);

  const submit = async () => {
    if (!rating) return setError("Pick a star rating first.");
    setBusy(true);
    setError("");
    try {
      const review = await api.putReview(listing.id, {
        rating,
        comment: comment || null,
      });
      state.setData((s) => (s ? { ...s, existing: review } : s));
      setDone(true);
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.details?.comment
          ? e.details.comment
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const e: ReviewEligibility | null = state.data;
  // Nothing to rate before there has been any contact: a heading over one
  // grey line of "not yet" only padded the page. Showing the seller's details
  // reloads this (contactShown), and the section arrives with the form.
  if (!e || e.reason === "no-enquiry") return null;

  return (
    <section
      className={styles.section()}
      aria-labelledby="listing-review-title"
    >
      <Heading id="listing-review-title">
        {e.existing
          ? "Your review of this seller"
          : `Rate ${listing.seller.displayName}`}
      </Heading>
      {e.reason === "profile-required" ? (
        <p className={styles.muted()}>
          <Link to={paths.me("profile")} className={linkStyles()}>
            Set up your profile
          </Link>{" "}
          first, so the seller knows who is reviewing them.
        </p>
      ) : (
        <form
          className={styles.form()}
          onSubmit={(ev) => {
            ev.preventDefault();
            void submit();
          }}
        >
          {/* The picker names itself "Rating" for a screen reader. */}
          <RatingPicker value={rating} onChange={setRating} />
          <Field
            label="What was it like?"
            optional
            htmlFor="listing-review-comment"
          >
            <TextArea
              id="listing-review-comment"
              value={comment}
              onChange={(ev) => setComment(ev.target.value)}
              maxLength={600}
              placeholder="Was the gear as described? Were they easy to deal with?"
            />
          </Field>
          {error && <Notice level="warn" alert title={error} />}
          {done && (
            <Notice title="Thanks, your review is live">
              It is on {listing.seller.displayName}'s profile now.
            </Notice>
          )}
          <div className={styles.formActions()}>
            <Button type="submit" variant="outline" disabled={busy}>
              {busy ? "Saving…" : e.existing ? "Update review" : "Post review"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
