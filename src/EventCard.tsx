/** The card of the event that is open on the map (src/MapEvents.tsx). */
import { Check, Flag, Trash2, X } from "lucide-react";
import type { Map as ChartMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  EVENT_KIND_NAMES,
  KEPT_DAYS,
  type MapEvent,
} from "../events/shared/types";
import { eventHref } from "../force5/src/siteNav";
import { eventPicture } from "../share/shared/links";
import { ShareButton } from "../shared/web/ShareDialog";
import { said } from "../shared/web/http";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Heading } from "../ui/Heading";
import { Link } from "../ui/Link";
import type { EventsApi } from "./eventsApi";
import EventPhotos from "./EventPhotos";
import { eventDay } from "./mapEvents";
import "./mapEvents.css";

/** What on it needs a sign-in. */
export type EventAct = "going" | "flag";

export default function EventCard({
  map,
  event,
  today,
  shownDay,
  reading,
  spotHref,
  asked,
  onAsk,
  onAnswered,
  api,
  onChanged,
  onGone,
  onClose,
}: {
  map: ChartMap;
  event: MapEvent;
  today: string;
  /** The day the map shows. */
  shownDay: string;
  /** The spot's forecast at the hour the map shows. */
  reading: string;
  spotHref: string;
  /** What the reader pressed, once they are signed in. */
  asked: EventAct | null;
  onAsk: (act: EventAct) => void;
  onAnswered: () => void;
  api: EventsApi;
  /** Reads the events again. */
  onChanged: () => Promise<void>;
  onGone: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const [removing, setRemoving] = useState(false);
  const run = (work: Promise<void>, then: () => unknown) => {
    setBusy(true);
    setError(null);
    void work
      .then(then)
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };

  useEffect(() => {
    if (!asked) return;
    onAnswered();
    if (asked === "going") run(api.going(event.id, !event.iAmGoing), onChanged);
    else run(api.flag(event.id), () => setReported(true));
    // Once for each press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The list it was pressed in has closed, and the focus with it.
    card.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    // As with a spot, the first tap away lets go and picks nothing.
    const press = (tap: MapMouseEvent) => {
      tap.preventDefault();
      onClose();
    };
    const key = (down: KeyboardEvent) => {
      if (
        down.key !== "Escape" ||
        document.querySelector(
          'dialog[open], [data-events-menu] [aria-expanded="true"]',
        )
      )
        return;
      down.stopPropagation();
      onClose();
    };
    map.on("click", press);
    window.addEventListener("keydown", key, true);
    return () => {
      map.off("click", press);
      window.removeEventListener("keydown", key, true);
    };
  }, [map, onClose]);

  const over = event.day < today;
  const goingWords = over ? "I was there" : "I’m going";
  const team = event.flags !== undefined;
  return (
    <Card
      ref={card}
      kind="float"
      pad="none"
      className="event-card"
      role="region"
      aria-label={event.title}
      tabIndex={-1}
      data-event-card={event.id}
      data-map-wall
    >
      <div className="event-head">
        <p className="event-line">
          {event.kind === "other" ? "" : `${EVENT_KIND_NAMES[event.kind]}, `}
          {eventDay(event.day, today)}, {event.from} to {event.to}
        </p>
        <Button
          variant="quiet"
          size="sm"
          icon
          aria-label="Close"
          onClick={onClose}
        >
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
      {event.photoUrl && (
        <img className="event-picture" src={event.photoUrl} alt="" />
      )}
      <div>
        <Heading level="card" as="h2">
          {event.title}
        </Heading>
        {event.by && <p className="event-line">By {event.by}</p>}
      </div>
      {event.details && <p className="event-details">{event.details}</p>}
      <p className="event-line">
        <Link href={spotHref}>{event.spotName}</Link>
        {event.day === shownDay
          ? reading && `, ${reading}`
          : over
            ? `. This is over, and is deleted ${KEPT_DAYS} days after its day`
            : `. On the map on ${eventDay(event.day, today)}`}
      </p>
      <EventPhotos
        event={event}
        over={over}
        api={api}
        reported={reported}
        onReport={() => onAsk("flag")}
        onChanged={onChanged}
      />
      <div className="event-foot">
        <Button
          variant={event.iAmGoing ? undefined : "primary"}
          pressed={event.iAmGoing}
          disabled={busy}
          onClick={() => onAsk("going")}
        >
          {event.iAmGoing && (
            <Check size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
          {goingWords}
        </Button>
        {event.going > 0 && (
          <span className="event-line">
            {event.going} {over ? "there" : "going"}
          </span>
        )}
        <span className="event-end">
          <ShareButton
            what={event.title}
            heading="Share this event"
            variant="quiet"
            things={[
              {
                title: `${event.title}, ${eventDay(event.day, today)}, ${event.spotName}`,
                href: eventHref(event.id),
                picture: event.photoUrl ?? eventPicture(event.id),
              },
            ]}
          />
          {event.mine || team ? (
            <Button
              variant="quiet"
              icon
              aria-label="Take it down"
              title="Take it down"
              disabled={busy}
              onClick={() => setRemoving(true)}
            >
              <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="quiet"
              icon
              aria-label={reported ? "Reported" : "Report a problem"}
              title={reported ? "Reported" : "Report a problem"}
              disabled={busy || reported}
              onClick={() => onAsk("flag")}
            >
              {reported ? (
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Flag size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
            </Button>
          )}
        </span>
      </div>
      {!!event.flags && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => run(api.keep(event.id), onChanged)}
        >
          Reported {event.flags === 1 ? "once" : `${event.flags} times`}, keep
          it
        </Button>
      )}
      {error !== null && (
        <p className="event-line" role="alert">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={removing}
        title="Take this event down?"
        confirmLabel="Take it down"
        busy={busy}
        onConfirm={() => run(api.takeDown(event.id), onGone)}
        onCancel={() => setRemoving(false)}
      >
        It’s deleted, and nobody can see it any more.
      </ConfirmDialog>
    </Card>
  );
}
