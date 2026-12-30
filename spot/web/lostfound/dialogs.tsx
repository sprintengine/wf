/** The questions the page asks: what you lost or found, whether it is yours, and whether to share an address. */
import { Camera } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  DETAILS_MAX,
  EMAIL_MAX,
  ITEMS,
  ITEM_NAMES,
  type Item,
  type Kind,
  type Report,
  type ReportInput,
} from "../../../lostfound/shared/types";
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  FileTile,
  Select,
  TextArea,
  TextInput,
  loadPlaces,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { said, type LostFoundApi } from "./api";
import { reportTitle } from "./ReportCard";

const styles = tv({
  slots: {
    days: "grid grid-cols-2 gap-3",
    error: "m-0 text-body text-warn",
    photo: "flex items-center gap-3",
    tile: "size-20 shrink-0",
    picture: "size-20 shrink-0 rounded-control object-cover",
    keep: "grid gap-1",
    hint: "m-0 text-body leading-normal text-ink-muted",
  },
});

/** What a thief would like and an owner would miss: kept back unless the finder says otherwise. */
const WORTH_KEEPING_BACK: readonly Item[] = [
  "wing",
  "board",
  "foil",
  "electronics",
];

/** A question with one thing to send, which stays open and says so when that fails. */
function Ask({
  open,
  title,
  send,
  sending,
  ready = true,
  onSend,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  send: string;
  sending: string;
  ready?: boolean;
  onSend: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [open]);
  const go = () => {
    setBusy(true);
    setError(null);
    onSend()
      .then(onClose, (reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  return (
    <Dialog
      open={open}
      title={title}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !ready} onClick={go}>
            {busy ? sending : send}
          </Button>
        </>
      }
    >
      {children}
      {error && (
        <p className={styles().error()} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

type Places = Awaited<ReturnType<typeof loadPlaces>>;

/** Every spot, a county at a time. */
export function usePlaces(): [string, Places][] {
  const [places, setPlaces] = useState<Places>([]);
  useEffect(() => {
    let here = true;
    loadPlaces().then(
      (all) => here && setPlaces(all),
      () => {},
    );
    return () => {
      here = false;
    };
  }, []);
  const counties = new Map<string, Places>();
  for (const place of [...places].sort((a, b) => a.name.localeCompare(b.name)))
    counties.set(place.county || "Elsewhere", [
      ...(counties.get(place.county || "Elsewhere") ?? []),
      place,
    ]);
  return [...counties].sort(([a], [b]) => a.localeCompare(b));
}

export const SpotOptions = ({ counties }: { counties: [string, Places][] }) =>
  counties.map(([county, places]) => (
    <optgroup key={county} label={county}>
      {places.map((place) => (
        <option key={place.id} value={place.id}>
          {place.name}
        </option>
      ))}
    </optgroup>
  ));

export function ReportDialog({
  kind,
  spot,
  today,
  counties,
  api,
  onDone,
  onClose,
}: {
  /** Null while it is shut. */
  kind: Kind | null;
  spot: string | null;
  today: string;
  counties: [string, Places][];
  api: LostFoundApi;
  onDone: () => void;
  onClose: () => void;
}) {
  // Kept while the dialog fades, so its words do not change on the way out.
  const [was, setWas] = useState<Kind>("found");
  const lost = (kind ?? was) === "lost";
  const blank = {
    item: "" as Item | "",
    spotId: spot ?? "",
    from: today,
    to: today,
    details: "",
  };
  const [form, setForm] = useState(blank);
  const [keep, setKeep] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<{ key: string; preview: string } | null>(
    null,
  );
  const [adding, setAdding] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  useEffect(() => {
    if (!kind) return;
    setWas(kind);
    setForm(blank);
    setKeep(null);
    setPhoto(null);
    setPhotoError(null);
    // A new report each time it opens, and not again while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const s = styles();
  const id = useId();
  const set = (change: Partial<typeof form>) =>
    setForm((f) => ({ ...f, ...change }));
  const hidden =
    keep ??
    (!lost && form.item !== "" && WORTH_KEEPING_BACK.includes(form.item));

  const add = ([file]: File[]) => {
    setAdding(true);
    setPhotoError(null);
    api
      .photo(file)
      .then(setPhoto, (reason: unknown) => setPhotoError(said(reason)))
      .finally(() => setAdding(false));
  };

  return (
    <Ask
      open={kind !== null}
      title={lost ? "What did you lose?" : "What did you find?"}
      send="Post"
      sending="Posting…"
      ready={Boolean(
        form.item &&
        form.spotId &&
        form.to &&
        (!lost || form.from) &&
        form.details.trim() &&
        !adding,
      )}
      onSend={async () => {
        await api.report({
          ...form,
          from: lost ? form.from : form.to,
          kind: lost ? "lost" : "found",
          hidden,
          photoKey: photo?.key ?? null,
        } as ReportInput);
        onDone();
      }}
      onClose={onClose}
    >
      <Field label="What it is" htmlFor={`${id}-item`}>
        <Select
          id={`${id}-item`}
          value={form.item}
          onChange={(event) => set({ item: event.target.value as Item })}
        >
          <option value="" disabled>
            Choose
          </option>
          {ITEMS.map((item) => (
            <option key={item} value={item}>
              {ITEM_NAMES[item]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Spot" htmlFor={`${id}-spot`}>
        <Select
          id={`${id}-spot`}
          value={form.spotId}
          onChange={(event) => set({ spotId: event.target.value })}
        >
          <option value="" disabled>
            Choose
          </option>
          <SpotOptions counties={counties} />
        </Select>
      </Field>
      <div className={lost ? s.days() : undefined}>
        {lost && (
          <Field label="Lost on or after" htmlFor={`${id}-from`}>
            <TextInput
              id={`${id}-from`}
              type="date"
              max={today}
              value={form.from}
              onChange={(event) => {
                const from = event.target.value;
                set({ from, to: form.to < from ? from : form.to });
              }}
            />
          </Field>
        )}
        <Field
          label={lost ? "And no later than" : "Day you found it"}
          htmlFor={`${id}-to`}
        >
          <TextInput
            id={`${id}-to`}
            type="date"
            min={lost ? form.from : undefined}
            max={today}
            value={form.to}
            onChange={(event) => set({ to: event.target.value })}
          />
        </Field>
      </div>
      <Field
        label="Describe it"
        hint="Brand, size, colour, and any marks or repairs"
        htmlFor={`${id}-details`}
      >
        <TextArea
          id={`${id}-details`}
          grow
          rows={3}
          maxLength={DETAILS_MAX}
          value={form.details}
          onChange={(event) => set({ details: event.target.value })}
        />
      </Field>
      <Field label="Photo" optional error={photoError ?? undefined}>
        <div className={s.photo()}>
          {photo ? (
            <>
              <img className={s.picture()} src={photo.preview} alt="" />
              <Button size="sm" onClick={() => setPhoto(null)}>
                Remove
              </Button>
            </>
          ) : (
            <FileTile
              className={s.tile()}
              accept="image/*"
              aria-label="Add a photo"
              onFiles={add}
            >
              {adding ? (
                "Adding…"
              ) : (
                <Camera size={20} strokeWidth={1.75} aria-hidden="true" />
              )}
            </FileTile>
          )}
        </div>
      </Field>
      <div className={s.keep()}>
        <Checkbox
          checked={hidden}
          onChange={(event) => setKeep(event.target.checked)}
        >
          Keep the description and photo back
        </Checkbox>
        <p className={s.hint()}>
          {hidden
            ? "People see what it is, the spot and the day. You check the rest against what they tell you."
            : "Everyone can see the description and photo."}
        </p>
      </div>
    </Ask>
  );
}

function EmailField({
  value,
  onChange,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  hint: string;
}) {
  const id = useId();
  return (
    <Field label="Your email address" hint={hint} htmlFor={id}>
      <TextInput
        id={id}
        type="email"
        autoComplete="email"
        maxLength={EMAIL_MAX}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

const looksLikeEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

/** "It's mine", to a find, or "I found it", to a loss. */
export function AnswerDialog({
  report,
  api,
  onDone,
  onClose,
}: {
  report: Report | null;
  api: LostFoundApi;
  onDone: () => void;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [was, setWas] = useState(report);
  useEffect(() => {
    if (!report) return;
    setWas(report);
    setMessage("");
  }, [report]);
  const id = useId();
  const about = report ?? was;
  const found = about?.kind === "found";
  return (
    <Ask
      open={report !== null}
      title={about ? reportTitle(about) : ""}
      send="Send"
      sending="Sending…"
      ready={Boolean(message.trim()) && looksLikeEmail(email)}
      onSend={async () => {
        await api.answer(report!.id, message, email);
        onDone();
      }}
      onClose={onClose}
    >
      <Field
        label={found ? "Describe yours" : "Describe what you found"}
        hint={
          found
            ? "Brand, size, colour, and any marks or repairs. The finder checks it against what they have."
            : "What it looks like and where it is now. The owner says if it is theirs."
        }
        htmlFor={id}
      >
        <TextArea
          id={id}
          grow
          rows={3}
          maxLength={DETAILS_MAX}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>
      <EmailField
        value={email}
        onChange={setEmail}
        hint="They see it only if they say yes. Use one that doesn’t give your name if you’d rather not share it."
      />
    </Ask>
  );
}

/** Yes to an answer: the two addresses are shared, and the report leaves the list. */
export function YesDialog({
  answerId,
  api,
  onDone,
  onClose,
}: {
  answerId: string | null;
  api: LostFoundApi;
  onDone: () => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  return (
    <Ask
      open={answerId !== null}
      title="Share your email address?"
      send="Share"
      sending="Sharing…"
      ready={looksLikeEmail(email)}
      onSend={async () => {
        await api.yes(answerId!, email);
        onDone();
      }}
      onClose={onClose}
    >
      <p className="m-0">
        You’ll each see the other’s address, so you can arrange to meet. Your
        report leaves the list, and anyone else who answered is told no.
      </p>
      <EmailField
        value={email}
        onChange={setEmail}
        hint="Only this person sees it"
      />
    </Ask>
  );
}
