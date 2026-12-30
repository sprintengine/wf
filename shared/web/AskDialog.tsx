/**
 * What the dialogs that ask a reader for something share (a lost and found
 * report, an event on the map): the dialog itself, which stays open and says
 * so when sending fails, a photo, and the spots to choose from.
 */
import { Camera } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, Dialog, Field, FileTile, loadPlaces } from "../../ui";
import { tv } from "../../ui/tv";
import { said } from "./http";
import type { UploadedPhoto } from "./uploadPhoto";

const styles = tv({
  slots: {
    error: "m-0 text-body text-warn",
    photo: "flex items-center gap-3",
    tile: "size-20 shrink-0",
    picture: "size-20 shrink-0 rounded-control object-cover",
  },
});

/** A question with one thing to send, which stays open and says so when that fails. */
export function Ask({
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

type Place = Awaited<ReturnType<typeof loadPlaces>>[number];
/** The spots of each county, by its name. */
export type Places = [string, Place[]][];

/** Every spot, a county at a time. */
export function usePlaces(): Places {
  const [places, setPlaces] = useState<Place[]>([]);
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
  const counties = new Map<string, Place[]>();
  for (const place of [...places].sort((a, b) => a.name.localeCompare(b.name)))
    counties.set(place.county || "Elsewhere", [
      ...(counties.get(place.county || "Elsewhere") ?? []),
      place,
    ]);
  return [...counties].sort(([a], [b]) => a.localeCompare(b));
}

export const SpotOptions = ({ counties }: { counties: Places }) =>
  counties.map(([county, places]) => (
    <optgroup key={county} label={county}>
      {places.map((place) => (
        <option key={place.id} value={place.id}>
          {place.name}
        </option>
      ))}
    </optgroup>
  ));

/** A photo being chosen: uploaded as it is, and named by its key when the rest is sent. */
export function usePhoto(upload: (file: File) => Promise<UploadedPhoto>) {
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clear = useCallback(() => {
    setPhoto(null);
    setError(null);
  }, []);
  const add = ([file]: File[]) => {
    setAdding(true);
    setError(null);
    upload(file)
      .then(setPhoto, (reason: unknown) => setError(said(reason)))
      .finally(() => setAdding(false));
  };
  return { photo, adding, error, add, clear };
}

export function PhotoField({
  label,
  hint,
  of: { photo, adding, error, add, clear },
}: {
  label: string;
  hint?: string;
  of: ReturnType<typeof usePhoto>;
}) {
  const s = styles();
  return (
    <Field label={label} hint={hint} optional error={error ?? undefined}>
      <div className={s.photo()}>
        {photo ? (
          <>
            <img className={s.picture()} src={photo.preview} alt="" />
            <Button size="sm" onClick={clear}>
              Remove
            </Button>
          </>
        ) : (
          <FileTile
            className={s.tile()}
            accept="image/*"
            aria-label={`Add a ${label.toLowerCase()}`}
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
  );
}
