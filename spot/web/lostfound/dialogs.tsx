/** The questions the page asks: what you lost or found, whether it is yours, and whether to share an address. */
import { useEffect, useId, useState } from "react";
import {
  DETAILS_MAX,
  EMAIL_MAX,
  ITEMS,
  ITEM_NAMES,
  reportTitle,
  type Item,
  type Kind,
  type Report,
  type ReportInput,
} from "../../../lostfound/shared/types";
import {
  Ask,
  PhotoField,
  SpotOptions,
  usePhoto,
  type Places,
} from "../../../shared/web/AskDialog";
import { Checkbox, Field, Select, TextArea, TextInput } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { LostFoundApi } from "./api";

const styles = tv({
  slots: {
    // A date in full is wider than half of a small phone.
    days: "grid gap-3 sm:grid-cols-2",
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
  counties: Places;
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
  const photo = usePhoto(api.photo);
  useEffect(() => {
    if (!kind) return;
    setWas(kind);
    setForm(blank);
    setKeep(null);
    photo.clear();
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
        !photo.adding,
      )}
      onSend={async () => {
        await api.report({
          ...form,
          from: lost ? form.from : form.to,
          kind: lost ? "lost" : "found",
          hidden,
          photoKey: photo.photo?.key ?? null,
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
      <PhotoField label="Photo" of={photo} />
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
