/**
 * The photos people who are going have added to an event: a grid on its page
 * (./EventPage.tsx), and each of them large when it is pressed.
 */
import { Camera, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  PHOTOS_EACH,
  PHOTOS_MAX,
  type MapEvent,
} from "../../../events/shared/types";
import type { EventsApi } from "../../../shared/web/eventsApi";
import { said } from "../../../shared/web/http";
import { Button, Dialog, FileTile, Heading, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";

const styles = tv({
  slots: {
    base: "grid content-start gap-3",
    grid: "grid grid-cols-3 gap-2 wide:max-rail:grid-cols-2",
    photo: "aspect-square min-w-0 overflow-hidden rounded-control bg-well",
    small: "block h-full w-full object-cover",
    tile: "aspect-square min-w-0",
    strip:
      "flex snap-x snap-mandatory overflow-x-auto rounded-control bg-well scrollbar-none",
    large: "h-96 max-h-svh w-full shrink-0 snap-center object-contain",
    bar: "flex items-center gap-2",
    end: "ml-auto",
    error: "m-0 text-body text-warn",
  },
});

/** Whether there are photos to show, or a place to add one. */
export const showsPhotos = (event: MapEvent) =>
  event.photos.length > 0 || event.iAmGoing || event.mine;

export function EventPhotos({
  event,
  over,
  api,
  onChanged,
}: {
  event: MapEvent;
  /** Its day has passed. */
  over: boolean;
  api: EventsApi;
  onChanged: () => Promise<void>;
}) {
  const s = styles();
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

  const tile = mayAdd && room > 0;
  const problem = error !== null && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );
  return (
    <section className={s.base()} aria-labelledby="photos" data-event-photos>
      <Heading id="photos">Photos</Heading>
      <div className={s.grid()}>
        {photos.map((p, i) => (
          <Pressable
            key={p.id}
            className={s.photo()}
            aria-label={`Photo ${i + 1} of ${photos.length}`}
            onClick={() => setAt(i)}
          >
            <img className={s.small()} src={p.url} alt="" loading="lazy" />
          </Pressable>
        ))}
        {tile && (
          <FileTile
            className={s.tile()}
            accept="image/*"
            multiple
            aria-label="Add photos"
            onFiles={(files) => adding === null && void add(files)}
          >
            <Camera size={20} strokeWidth={1.75} aria-hidden="true" />
            {adding ?? (over ? "Add yours" : "Add photos")}
          </FileTile>
        )}
      </div>
      {!open && problem}
      <Dialog
        open={open}
        size="wide"
        title={event.title}
        aside={photos.length > 1 ? `${shown + 1} of ${photos.length}` : ""}
        onClose={() => setAt(null)}
      >
        <div
          className={s.strip()}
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
                className={s.large()}
                src={p.url}
                alt={`Photo ${i + 1} of ${photos.length}`}
                loading="lazy"
              />
            ))}
        </div>
        {problem}
        <div className={s.bar()}>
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
          {(photo?.mine || event.mine || event.flags !== undefined) && (
            <Button
              className={s.end()}
              variant="quiet"
              disabled={removing}
              onClick={() => void remove()}
            >
              <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
              Remove this photo
            </Button>
          )}
        </div>
      </Dialog>
    </section>
  );
}
