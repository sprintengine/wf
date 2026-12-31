/**
 * The form an event is added with, from the map (src/MapEvents.tsx) and from a
 * spot's page (spot/web/SpotApp.tsx): a picture or a brand's name stands for it
 * on the map.
 */
import { useEffect, useId, useState } from "react";
import {
  AHEAD_DAYS,
  BY_MAX,
  DETAILS_MAX,
  EVENT_KINDS,
  EVENT_KIND_NAMES,
  TITLE_MAX,
  type EventInput,
  type EventKind,
  type MapEvent,
} from "../../events/shared/types";
import { Ask, PhotoField, SpotOptions, usePhoto, usePlaces } from "./AskDialog";
import { Field } from "../../ui/Field";
import { Select } from "../../ui/Select";
import { TextArea } from "../../ui/TextArea";
import { TextInput } from "../../ui/TextInput";
import type { EventsApi } from "./eventsApi";
import "./addEvent.css";

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});
const irishDate = (time: number) => dateFormat.format(new Date(time));

/** A clock time some hours on, and no later than the last minute of the day. */
export function hoursOn(time: string, hours: number): string {
  const hour = Number(time.slice(0, 2)) + hours;
  return hour > 23
    ? "23:59"
    : `${String(hour).padStart(2, "0")}${time.slice(2)}`;
}

export default function AddEvent({
  open,
  day,
  from,
  spotId,
  api,
  onAdded,
  onClose,
}: {
  open: boolean;
  /** The day and hour the page shows, and the spot it is on, if any. */
  day: string;
  from: string;
  spotId: string | null;
  api: EventsApi;
  onAdded: (event: MapEvent) => void;
  onClose: () => void;
}) {
  const today = irishDate(Date.now());
  const blank = {
    title: "",
    by: "",
    kind: "" as EventKind | "",
    spotId: spotId ?? "",
    day: day < today ? today : day,
    from,
    to: hoursOn(from, 2),
    details: "",
  };
  const [form, setForm] = useState(blank);
  const photo = usePhoto(api.photo);
  const counties = usePlaces();
  useEffect(() => {
    if (!open) return;
    setForm(blank);
    photo.clear();
    // A new event each time it opens, and not again while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const id = useId();
  const set = (change: Partial<typeof form>) =>
    setForm((was) => ({ ...was, ...change }));
  const backwards = Boolean(form.from && form.to && form.to <= form.from);

  return (
    <Ask
      open={open}
      title="Add an event"
      send="Add to the map"
      sending="Adding…"
      ready={Boolean(
        form.title.trim() &&
        form.kind &&
        form.spotId &&
        form.day &&
        form.from &&
        form.to &&
        !backwards &&
        !photo.adding,
      )}
      onSend={async () =>
        onAdded(
          await api.add({
            ...form,
            by: form.by || null,
            photoKey: photo.photo?.key ?? null,
          } as EventInput),
        )
      }
      onClose={onClose}
    >
      <Field label="Name" htmlFor={`${id}-title`}>
        <TextInput
          id={`${id}-title`}
          maxLength={TITLE_MAX}
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
        />
      </Field>
      <Field label="Kind" htmlFor={`${id}-kind`}>
        <Select
          id={`${id}-kind`}
          value={form.kind}
          onChange={(event) => set({ kind: event.target.value as EventKind })}
        >
          <option value="" disabled>
            Choose
          </option>
          {EVENT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {EVENT_KIND_NAMES[kind]}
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
      <Field label="Day" htmlFor={`${id}-day`}>
        <TextInput
          id={`${id}-day`}
          type="date"
          min={today}
          max={irishDate(Date.now() + AHEAD_DAYS * 86400000)}
          value={form.day}
          onChange={(event) => set({ day: event.target.value })}
        />
      </Field>
      <div className="event-times">
        <Field label="From" htmlFor={`${id}-from`}>
          <TextInput
            id={`${id}-from`}
            type="time"
            value={form.from}
            onChange={(event) => set({ from: event.target.value })}
          />
        </Field>
        <Field
          label="To"
          htmlFor={`${id}-to`}
          error={backwards ? "This is before it starts" : undefined}
        >
          <TextInput
            id={`${id}-to`}
            type="time"
            value={form.to}
            onChange={(event) => set({ to: event.target.value })}
          />
        </Field>
      </div>
      <PhotoField label="Picture or logo" of={photo} />
      <Field label="Brand or club" optional htmlFor={`${id}-by`}>
        <TextInput
          id={`${id}-by`}
          maxLength={BY_MAX}
          value={form.by}
          onChange={(event) => set({ by: event.target.value })}
        />
      </Field>
      <Field label="What to know" optional htmlFor={`${id}-details`}>
        <TextArea
          id={`${id}-details`}
          grow
          rows={3}
          maxLength={DETAILS_MAX}
          value={form.details}
          onChange={(event) => set({ details: event.target.value })}
        />
      </Field>
    </Ask>
  );
}
