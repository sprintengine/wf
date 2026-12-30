/**
 * The photos people who are going have added to an event: a grid on its card
 * (src/EventCard.tsx), and each of them large when it is pressed.
 */
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PHOTOS_EACH, PHOTOS_MAX, type MapEvent } from "../events/shared/types";
import { said } from "../shared/web/http";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { FileTile } from "../ui/FileButton";
import { Pressable } from "../ui/Pressable";
import type { EventsApi } from "./eventsApi";

/** Two rows of the card's grid. */
const ON_CARD = 8;

export default function EventPhotos({
  event,
  over,
  api,
  reported,
  onReport,
  onChanged,
}: {
  event: MapEvent;
  /** Its day has passed. */
  over: boolean;
  api: EventsApi;
  reported: boolean;
  onReport: () => void;
  onChanged: () => Promise<void>;
}) {
  const { photos } = event;
  /** The one that is open, by its place. */
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const room = Math.min(
    PHOTOS_EACH - photos.filter((p) => p.mine).length,
    PHOTOS_MAX - photos.length,
  );
  const mayAdd = event.iAmGoing || event.mine;
  const add = async (files: File[]) => {
    const sent = files.slice(0, room);
    setError(null);
    const keys: string[] = [];
    try {
      for (const [i, file] of sent.entries()) {
        setAdding(sent.length > 1 ? `${i + 1} of ${sent.length}` : "Adding…");
        const { key, preview } = await api.photo(file);
        URL.revokeObjectURL(preview);
        keys.push(key);
      }
      if (sent.length < files.length)
        setError(`You can add ${PHOTOS_EACH} photos to an event.`);
    } catch (reason) {
      setError(said(reason));
    }
    // One that fails does not lose those before it.
    try {
      if (keys.length) {
        await api.addPhotos(event.id, keys);
        await onChanged();
      }
    } catch (reason) {
      setError(said(reason));
    }
    setAdding(null);
  };

  const strip = useRef<HTMLDivElement>(null);
  const open = at !== null && photos.length > 0;
  const shown = at === null ? 0 : Math.min(at, photos.length - 1);
  const go = (to: number, smooth = true) => {
    const el = strip.current;
    if (!el || to < 0 || to >= photos.length) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: to * el.clientWidth,
      behavior: smooth && !still ? "smooth" : "instant",
    });
  };
  useEffect(() => {
    if (open) go(shown, false);
    // Only as it opens: from there the strip is the reader's to move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const photo = photos[shown];
  const remove = async () => {
    setRemoving(true);
    setError(null);
    try {
      await api.removePhoto(event.id, photo.id);
      if (photos.length === 1) setAt(null);
      await onChanged();
    } catch (reason) {
      setError(said(reason));
    }
    setRemoving(false);
  };

  if (!photos.length && !mayAdd) return null;
  const tile = mayAdd && room > 0;
  const places = ON_CARD - (tile ? 1 : 0);
  const onCard = photos.length > places ? places - 1 : photos.length;
  const problem = error !== null && (
    <p className="event-line" role="alert">
      {error}
    </p>
  );
  return (
    <div className="event-photos" data-event-photos>
      {photos.length === 0 ? (
        <FileTile
          className="event-photos-first"
          accept="image/*"
          multiple
          aria-label="Add photos"
          onFiles={(files) => adding === null && void add(files)}
        >
          <Camera size={18} strokeWidth={1.75} aria-hidden="true" />
          {adding ?? (over ? "Add your photos" : "Add photos")}
        </FileTile>
      ) : (
        <div className="event-photos-grid">
          {photos.slice(0, onCard).map((p, i) => (
            <Pressable
              key={p.id}
              className="event-photo"
              aria-label={`Photo ${i + 1} of ${photos.length}`}
              onClick={() => setAt(i)}
            >
              <img src={p.url} alt="" loading="lazy" />
            </Pressable>
          ))}
          {onCard < photos.length && (
            <Pressable
              className="event-photo"
              aria-label={`See all ${photos.length} photos`}
              onClick={() => setAt(onCard)}
            >
              +{photos.length - onCard}
            </Pressable>
          )}
          {tile && (
            <FileTile
              className="event-photo"
              accept="image/*"
              multiple
              aria-label="Add photos"
              onFiles={(files) => adding === null && void add(files)}
            >
              {adding ?? (
                <Camera size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
            </FileTile>
          )}
        </div>
      )}
      {!open && problem}
      <Dialog
        open={open}
        size="wide"
        title={event.title}
        aside={photos.length > 1 ? `${shown + 1} of ${photos.length}` : ""}
        onClose={() => setAt(null)}
      >
        <div
          className="event-strip"
          ref={strip}
          role="group"
          aria-label="Photos"
          tabIndex={0}
          onScroll={({ currentTarget: el }) => {
            if (open && el.clientWidth)
              setAt(Math.round(el.scrollLeft / el.clientWidth));
          }}
          onKeyDown={(down) => {
            const by = { ArrowLeft: -1, ArrowRight: 1 }[down.key];
            if (!by) return;
            down.preventDefault();
            go(shown + by);
          }}
        >
          {open &&
            photos.map((p, i) => (
              <img
                key={p.id}
                src={p.url}
                alt={`Photo ${i + 1} of ${photos.length}`}
                loading="lazy"
              />
            ))}
        </div>
        {problem}
        <div className="event-foot">
          {photos.length > 1 && (
            <>
              <Button
                icon
                aria-label="Previous photo"
                disabled={shown === 0}
                onClick={() => go(shown - 1)}
              >
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button
                icon
                aria-label="Next photo"
                disabled={shown === photos.length - 1}
                onClick={() => go(shown + 1)}
              >
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </>
          )}
          <span className="event-end">
            {photo?.mine || event.mine || event.flags !== undefined ? (
              <Button
                variant="quiet"
                disabled={removing}
                onClick={() => void remove()}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                Remove this photo
              </Button>
            ) : (
              <Button variant="quiet" disabled={reported} onClick={onReport}>
                {reported ? (
                  <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Flag size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
                {reported ? "Reported" : "Report a problem"}
              </Button>
            )}
          </span>
        </div>
      </Dialog>
    </div>
  );
}
