import { ArrowLeft, ArrowRight, Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, FileTile, Heading, Tag } from "../../../ui";
import { buttonStyles } from "../../../ui/Button";
import { fieldStyles } from "../../../ui/Field";
import { tv } from "../../../ui/tv";
import { ApiRequestError, useApi } from "../api";
import { useMarketAuth } from "../auth";
import {
  BackLink,
  Field,
  LoadError,
  MoreGear,
  Notice,
  PageSkeleton,
  Select,
  TextArea,
  TextInput,
  errorMessage,
  sharedStyles,
  useAsync,
  usePageTitle,
} from "../components";
import { Link, navigate, paths } from "../router";
import {
  CATEGORIES,
  CONDITIONS,
  COUNTIES,
  CURRENCIES,
  LIMITS,
  type Listing,
  type ListingInput,
  type PhotoInput,
  type Profile,
} from "../../shared/types";
import { userInputSchema } from "../../../site/shared/validate";
import {
  issuesByField,
  listingInputSchema,
  parsePriceInput,
} from "../../shared/validate";

export const sellStyles = tv({
  slots: {
    /** Every section of the form, down the page. */
    page: "flex min-w-0 flex-col gap-8",
    /** What a box holds, when it is one thing after another. */
    stack: "flex min-w-0 flex-col gap-5",
    /** A section of the form: its heading, and its fields. */
    section: "flex min-w-0 flex-col gap-5",
    /** A heading and whatever explains it. */
    head: "flex flex-col gap-2",
    meta: "m-0 text-body text-ink-muted",
    /** What is wrong with the photographs, which are not a field. */
    error: "m-0 font-body text-body text-warn",
    /** Who the ad goes out under and where buyers write to, over the button that publishes it. */
    contact: "m-0 text-body text-ink-muted",
    address: "font-medium text-ink wrap-anywhere",

    // ---- the photo uploader -------------------------------------------------

    /** As many tiles as fit, at a photograph's size. */
    tiles: "grid grid-cols-tiles gap-3",
    // A photograph, cut to a control's corner on the soft ground.
    tile: "group relative aspect-4/3 overflow-hidden rounded-control bg-sunken",
    /** An upload still on its way is dimmed until it has landed. */
    image: "block size-full object-cover group-data-busy:opacity-50",
    badge: "absolute top-1 left-1",
    tools: "absolute inset-x-1 bottom-1 flex justify-between gap-1",
    reorder: "flex items-center gap-1",
    /*
     * The tools lie on the photograph: the kit's outlined button, with the
     * deeper shadow a mark over a picture carries. A step that cannot be
     * taken stays solid, faded, rather than vanishing into the photograph.
     */
    tool: "shadow-marker disabled:bg-ground",
    /** The way to add more, in the shape of what it will become. */
    add: "aspect-4/3",
  },
});

interface PhotoItem extends PhotoInput {
  /** Local key for React; ids and storage keys are both unique so either serves. */
  localId: string;
  url: string;
  busy?: boolean;
  error?: string;
}

interface FormState {
  title: string;
  category: string;
  condition: string;
  brand: string;
  sizeLabel: string;
  year: string;
  price: string;
  currency: string;
  county: string;
  town: string;
  description: string;
  photos: PhotoItem[];
}

const empty = (defaultCounty: string): FormState => ({
  title: "",
  // Chosen by the seller, never by default: a wetsuit listed under "Wings"
  // because nobody touched the menu is a listing buyers cannot find.
  category: "",
  condition: "",
  brand: "",
  sizeLabel: "",
  year: "",
  price: "",
  currency: "EUR",
  county: defaultCounty,
  town: "",
  description: "",
  photos: [],
});

const fromListing = (l: Listing): FormState => ({
  title: l.title,
  category: l.category,
  condition: l.condition,
  brand: l.brand ?? "",
  sizeLabel: l.sizeLabel ?? "",
  year: l.year ? String(l.year) : "",
  price: (l.priceCents / 100).toString(),
  currency: l.currency,
  county: l.county,
  town: l.town ?? "",
  description: l.description,
  photos: l.photos.map((p) => ({
    localId: p.id,
    id: p.id,
    url: p.url,
    width: p.width,
    height: p.height,
  })),
});

export default function SellPage({ editId }: { editId?: string }) {
  usePageTitle(editId ? "Edit listing" : "Sell your gear");
  const api = useApi();
  const auth = useMarketAuth();
  const me = useAsync(
    () => (auth.signedIn ? api.me() : Promise.resolve(null)),
    [api, auth.signedIn],
  );
  const existing = useAsync(
    () => (editId ? api.getListing(editId) : Promise.resolve(null)),
    [api, editId],
  );

  const styles = sellStyles();
  const shared = sharedStyles();

  if (!auth.loaded || me.loading || (editId && existing.loading)) {
    return <PageSkeleton />;
  }

  if (!auth.signedIn) {
    return (
      <section className={styles.stack()}>
        <Heading level="page">Sell your gear</Heading>
        {auth.provider === "none" ? (
          <Notice
            level="warn"
            title="Sign-in is not available on this version of the site"
          />
        ) : (
          <div className={shared.formActions()}>
            <Button variant="primary" size="lg" onClick={auth.signIn}>
              Sign in to continue
            </Button>
          </div>
        )}
        <MoreGear title="For sale now" />
      </section>
    );
  }

  if (me.error || existing.error || !me.data)
    return (
      <LoadError
        message={me.error ?? existing.error ?? "Try again in a moment."}
        onRetry={() => {
          me.reload();
          existing.reload();
        }}
      />
    );

  if (editId && existing.data && !existing.data.isOwner) {
    return (
      <Notice level="warn" title="Only the seller can edit this listing" />
    );
  }

  return (
    <ListingForm
      profile={me.data.profile}
      existing={existing.data ?? undefined}
    />
  );
}

function ListingForm({
  profile,
  existing,
}: {
  profile: Profile;
  existing?: Listing;
}) {
  const api = useApi();
  const auth = useMarketAuth();
  // Selling is the one thing that needs a way to reach you (the API answers
  // 409 contact_required without one). It is the address they signed in with
  // until they say otherwise, shown before they publish and kept when they do.
  const [savedEmail, setSavedEmail] = useState(profile.contactEmail);
  const [email, setEmail] = useState(
    profile.contactEmail ?? auth.identity.email ?? "",
  );
  const [editingEmail, setEditingEmail] = useState(!email);
  const [form, setForm] = useState<FormState>(() =>
    existing ? fromListing(existing) : empty(profile.county ?? ""),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<FormState>) =>
    setForm((f) => ({ ...f, ...patch }));

  const build = (): ListingInput => ({
    title: form.title,
    description: form.description,
    category: form.category as ListingInput["category"],
    condition: form.condition as ListingInput["condition"],
    brand: form.brand || null,
    sizeLabel: form.sizeLabel || null,
    year: form.year ? Number(form.year) : null,
    priceCents: parsePriceInput(form.price) ?? -1,
    currency: form.currency as ListingInput["currency"],
    county: form.county as ListingInput["county"],
    town: form.town || null,
    photos: form.photos
      .filter((p) => !p.busy && !p.error)
      .map((p) =>
        p.id ? { id: p.id } : { key: p.key, width: p.width, height: p.height },
      ),
  });

  const submit = async () => {
    if (form.photos.some((p) => p.busy))
      return setErrors({ photos: "Wait for the photos to finish uploading." });
    const input = build();
    const check = listingInputSchema.safeParse(input);
    const fieldErrors = check.success ? {} : issuesByField(check.error);
    if (input.priceCents < 0)
      fieldErrors.priceCents =
        "Enter a price like 450 or 449.99, or 0 for free.";
    const contactEmail = email.trim();
    const contact = userInputSchema.shape.contactEmail.safeParse(contactEmail);
    if (!contactEmail)
      fieldErrors.contactEmail =
        "Add an email address, so buyers can reach you";
    else if (!contact.success)
      fieldErrors.contactEmail = "Enter a valid email address";
    if (fieldErrors.contactEmail) setEditingEmail(true);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      // Once the fields have been marked, and not before: the first of them
      // is often a long way above the button that was pressed.
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>("[data-invalid]")
          ?.scrollIntoView({ block: "center", behavior: "smooth" }),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (contactEmail !== savedEmail) {
        // The name, county and words about them go back as they came: a PUT
        // without them would clear them.
        const { displayName, county, bio } = profile;
        await api.saveProfile({ displayName, county, bio, contactEmail });
        setSavedEmail(contactEmail);
      }
      const listing = existing
        ? await api.updateListing(existing.id, input)
        : await api.createListing(input);
      navigate(paths.listing(listing.id));
    } catch (e) {
      if (e instanceof ApiRequestError && e.details)
        setErrors({ ...e.details, _: e.message });
      else setErrors({ _: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const category = CATEGORIES.find((c) => c.id === form.category);
  const styles = sellStyles();
  const field = fieldStyles();
  const shared = sharedStyles();

  return (
    <form
      ref={formRef}
      className={styles.page()}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className={shared.head()}>
        {existing ? (
          <BackLink to={paths.listing(existing.id)} label="Back to listing">
            <Heading level="page">Edit listing</Heading>
          </BackLink>
        ) : (
          <Heading level="page">What are you selling?</Heading>
        )}
      </div>

      <section className={styles.section()} aria-labelledby="sell-photos">
        <div className={styles.head()}>
          <Heading
            id="sell-photos"
            aside={`${form.photos.length} / ${LIMITS.photosPerListing}`}
          >
            Photos
          </Heading>
          <p className={styles.meta()}>The first is the cover</p>
        </div>
        <PhotoUploader
          photos={form.photos}
          onChange={(photos) => set({ photos })}
        />
        {errors.photos && (
          <p className={styles.error()} role="alert">
            {errors.photos}
          </p>
        )}
      </section>

      <section className={styles.section()} aria-labelledby="sell-details">
        <Heading id="sell-details">Details</Heading>
        <Field label="Title" error={errors.title} htmlFor="listing-title">
          <TextInput
            id="listing-title"
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            maxLength={LIMITS.titleMax}
            placeholder="e.g. Duotone Unit 5m, 2024"
          />
        </Field>
        <div className={shared.formRow()}>
          <Field
            label="Category"
            hint={category?.hint}
            error={errors.category}
            htmlFor="listing-category"
          >
            <Select
              id="listing-category"
              value={form.category}
              onChange={(e) => set({ category: e.target.value })}
            >
              <option value="">Choose a category</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Condition"
            error={errors.condition}
            htmlFor="listing-condition"
          >
            <Select
              id="listing-condition"
              value={form.condition}
              onChange={(e) => set({ condition: e.target.value })}
            >
              <option value="">Choose a condition</option>
              {CONDITIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}: {c.hint}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className={shared.formRow()}>
          <Field
            label="Brand"
            optional
            error={errors.brand}
            htmlFor="listing-brand"
          >
            <TextInput
              id="listing-brand"
              value={form.brand}
              onChange={(e) => set({ brand: e.target.value })}
              maxLength={LIMITS.brandMax}
              placeholder="Duotone, Armstrong, F-One…"
            />
          </Field>
          <Field
            label="Size"
            optional
            error={errors.sizeLabel}
            htmlFor="listing-size"
          >
            <TextInput
              id="listing-size"
              value={form.sizeLabel}
              onChange={(e) => set({ sizeLabel: e.target.value })}
              maxLength={LIMITS.sizeMax}
              placeholder="5m, 95L, 1250cm², 85cm"
            />
          </Field>
          <Field
            label="Year"
            optional
            error={errors.year}
            htmlFor="listing-year"
          >
            <TextInput
              id="listing-year"
              inputMode="numeric"
              value={form.year}
              onChange={(e) =>
                set({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })
              }
              placeholder="2024"
            />
          </Field>
        </div>
      </section>

      <section className={styles.section()} aria-labelledby="sell-price">
        <Heading id="sell-price">Price and place</Heading>
        <div className={shared.formRow()}>
          <Field
            label="Price"
            hint="0 for free"
            error={errors.priceCents}
            htmlFor="listing-price"
          >
            <TextInput
              id="listing-price"
              inputMode="decimal"
              prefix={form.currency === "GBP" ? "£" : "€"}
              value={form.price}
              onChange={(e) => set({ price: e.target.value })}
              placeholder="450"
            />
          </Field>
          <Field
            label="Currency"
            error={errors.currency}
            htmlFor="listing-currency"
          >
            <Select
              id="listing-currency"
              value={form.currency}
              onChange={(e) => set({ currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className={shared.formRow()}>
          <Field label="County" error={errors.county} htmlFor="listing-county">
            <Select
              id="listing-county"
              value={form.county}
              onChange={(e) => set({ county: e.target.value })}
            >
              <option value="">Choose a county</option>
              {COUNTIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Town or area"
            optional
            error={errors.town}
            htmlFor="listing-town"
          >
            <TextInput
              id="listing-town"
              value={form.town}
              onChange={(e) => set({ town: e.target.value })}
              maxLength={LIMITS.townMax}
              placeholder="Tralee"
            />
          </Field>
        </div>
      </section>

      <section className={styles.section()} aria-labelledby="sell-desc">
        <Heading id="sell-desc">Description</Heading>
        {/* The section's heading is the text area's name, so the kit's Field,
            which always draws a label, is laid out here without one. */}
        <div
          className={field.base()}
          data-invalid={errors.description ? "" : undefined}
        >
          <TextArea
            id="listing-desc"
            aria-labelledby="sell-desc"
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            maxLength={LIMITS.descriptionMax}
            rows={7}
            placeholder="Age, use, repairs, what’s included"
          />
          <small className={field.hint()}>
            {form.description.length}/{LIMITS.descriptionMax}
          </small>
          {errors.description && (
            <span className={field.error()} role="alert">
              {errors.description}
            </span>
          )}
        </div>
      </section>

      {editingEmail ? (
        <Field
          label="Contact email"
          hint="Members see it only when they ask for it on your ad"
          error={errors.contactEmail}
          htmlFor="listing-email"
        >
          <TextInput
            id="listing-email"
            type="email"
            autoComplete="email"
            autoFocus={Boolean(email)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={120}
          />
        </Field>
      ) : (
        <p className={styles.contact()}>
          Posted as {profile.displayName}. Buyers who ask get{" "}
          <span className={styles.address()}>{email}</span>.{" "}
          <Button
            variant="link"
            size="sm"
            aria-label="Change contact email"
            onClick={() => setEditingEmail(true)}
          >
            Change
          </Button>
        </p>
      )}

      {errors._ && <Notice level="warn" alert title={errors._} />}
      <div className={shared.formActions({ sticky: existing != null })}>
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? "Saving…" : existing ? "Save changes" : "Publish listing"}
          {!busy && <ArrowRight size={16} aria-hidden="true" />}
        </Button>
        {/* An edit is left the way it was come into, beside the button that
            would keep it: the back link at the top is a long scroll away. */}
        {existing && (
          <Link
            to={paths.listing(existing.id)}
            className={buttonStyles({ variant: "quiet", size: "lg" })}
          >
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}

function PhotoUploader({
  photos,
  onChange,
}: {
  photos: PhotoItem[];
  onChange: (p: PhotoItem[]) => void;
}) {
  const api = useApi();
  const latest = useRef(photos);
  latest.current = photos;
  const styles = sellStyles();

  const release = (p: PhotoItem) =>
    p.url.startsWith("blob:") && URL.revokeObjectURL(p.url);
  // The photos as they are on leaving, not as they were on arriving.
  useEffect(() => () => latest.current.forEach(release), []);

  /**
   * Every change goes through here, which moves `latest` at once rather than
   * on the next render: two uploads that finish before React re-renders must
   * each patch the other's result, not the list from before either of them.
   */
  const commit = (next: PhotoItem[]) => {
    latest.current = next;
    onChange(next);
  };
  const patch = (localId: string, update: Partial<PhotoItem>) =>
    commit(
      latest.current.map((p) =>
        p.localId === localId ? { ...p, ...update } : p,
      ),
    );

  const add = async (files: File[]) => {
    const room = LIMITS.photosPerListing - latest.current.length;
    const picked = files.slice(0, Math.max(0, room));
    const items: PhotoItem[] = picked.map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      url: URL.createObjectURL(file),
      busy: true,
    }));
    commit([...latest.current, ...items]);
    await Promise.all(
      items.map(async (item, i) => {
        try {
          const uploaded = await api.uploadPhoto(picked[i]);
          patch(item.localId, {
            key: uploaded.key,
            width: uploaded.width,
            height: uploaded.height,
            busy: false,
          });
        } catch (e) {
          patch(item.localId, { busy: false, error: errorMessage(e) });
        }
      }),
    );
  };

  const remove = (localId: string) => {
    latest.current.filter((p) => p.localId === localId).forEach(release);
    commit(latest.current.filter((p) => p.localId !== localId));
  };
  const move = (index: number, delta: number) => {
    const next = [...latest.current];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    commit(next);
  };

  return (
    <div className={styles.tiles()}>
      {photos.map((p, i) => (
        <div
          key={p.localId}
          className={styles.tile()}
          data-busy={p.busy || undefined}
        >
          <img className={styles.image()} src={p.url} alt={`Photo ${i + 1}`} />
          {i === 0 && !p.error && (
            <Tag tone="glass" className={styles.badge()}>
              Cover
            </Tag>
          )}
          {p.error && (
            <Tag tone="off" className={styles.badge()} role="alert">
              Failed
            </Tag>
          )}
          <div className={styles.tools()}>
            <span className={styles.reorder()}>
              <Button
                variant="outline"
                icon
                size="sm"
                className={styles.tool()}
                aria-label="Move photo earlier"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                icon
                size="sm"
                className={styles.tool()}
                aria-label="Move photo later"
                disabled={i === photos.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </span>
            <Button
              variant="outline"
              icon
              size="sm"
              className={styles.tool()}
              aria-label="Remove photo"
              onClick={() => remove(p.localId)}
            >
              <X size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>
      ))}
      {photos.length < LIMITS.photosPerListing && (
        <FileTile
          className={styles.add()}
          accept="image/*"
          multiple
          aria-label="Add photos"
          onFiles={(files) => void add(files)}
        >
          <Camera size={22} strokeWidth={1.5} aria-hidden="true" />
          <span>Add photos</span>
        </FileTile>
      )}
    </div>
  );
}
