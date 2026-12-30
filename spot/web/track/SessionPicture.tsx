/**
 * A session as a picture to post anywhere: its line, its figures, the spot and
 * the day. It is drawn here on the device and sent nowhere. The line it is given
 * is the one a rider may share (share.ts `sharedLines`), without the two ends
 * of the track: that is where they parked, or live.
 */
import { useEffect, useState } from "react";
import type { SessionInput, SharedLine } from "../../../sessions/shared/types";
import { sessionFigures } from "../../../sessions/shared/words";
import { distanceKm, loadSpots } from "../../../mcp/api/forecast";
import { Button, Dialog, Skeleton, type ButtonProps } from "../../../ui";
import { tv } from "../../../ui/tv";
import { source } from "../useSpotForecast";

const styles = tv({
  slots: {
    picture:
      "block h-auto w-full rounded-surface bg-sunken dark:ring-1 dark:ring-line",
    words: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
  },
});

/** A spot further than this from the ride is not where it was. */
const SPOT_KM = 15;
const NAME = "wingfoil-session.png";

const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** What of a session is in its picture, beside its line. */
type Ridden = Omit<SessionInput, "lines">;

async function draw(
  session: Ridden,
  lines: readonly SharedLine[],
): Promise<File> {
  const points = lines.flatMap((line) => line.points);
  const middle = points[points.length >> 1];
  const [{ drawSession }, spots] = await Promise.all([
    // The letters it is written in, which nothing else here needs.
    import("../../../share/shared/pictures"),
    loadSpots(source()).catch(() => []),
  ]);
  const near =
    middle &&
    spots
      .map((spot) => ({
        spot,
        km: distanceKm({ lon: middle[0], lat: middle[1] }, spot),
      }))
      .sort((a, b) => a.km - b.km)[0];
  const picture = drawSession({
    name: near && near.km < SPOT_KM ? near.spot.name : "Wing foiling",
    day: day.format(Date.parse(session.day)).replace(",", ""),
    figures: sessionFigures(session),
    lines,
  });
  return new File([await picture.png()], NAME, { type: "image/png" });
}

function PictureDialog({
  open,
  session,
  lines,
  onClose,
}: {
  open: boolean;
  session: Ridden;
  lines: () => readonly SharedLine[];
  onClose: () => void;
}) {
  const s = styles();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    let left = false;
    let made: string | null = null;
    setFailed(false);
    draw(session, lines()).then(
      (drawn) => {
        if (left) return;
        made = URL.createObjectURL(drawn);
        setFile(drawn);
        setUrl(made);
      },
      (error: unknown) => {
        console.error(error);
        if (!left) setFailed(true);
      },
    );
    return () => {
      left = true;
      setFile(null);
      setUrl(null);
      if (made) URL.revokeObjectURL(made);
    };
    // Drawn once for each opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const sheet =
    file !== null && navigator.canShare?.({ files: [file] }) === true;
  const share = () =>
    file &&
    void navigator.share({ files: [file] }).then(onClose, (reason: unknown) => {
      // Closing the sheet is an answer, not a failure.
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setFailed(true);
    });

  return (
    <Dialog
      open={open}
      title="Share a picture"
      onClose={onClose}
      actions={
        url && (
          <>
            <Button
              variant={sheet ? "outline" : "primary"}
              href={url}
              download={NAME}
            >
              Save picture
            </Button>
            {sheet && (
              <Button variant="primary" onClick={share}>
                Share
              </Button>
            )}
          </>
        )
      }
    >
      {url ? (
        <img
          className={s.picture()}
          src={url}
          width={1200}
          height={630}
          alt="Your track, with the spot, the day, and your distance, time and top speed"
          data-session-picture
        />
      ) : (
        !failed && <Skeleton shape="block" className="min-h-40" />
      )}
      <p className={s.words()}>
        The picture is made on your device. The start and finish of your track
        are left out.
      </p>
      {failed && (
        <p className={s.error()} role="alert">
          That did not work. Try again.
        </p>
      )}
    </Dialog>
  );
}

/** The button that makes it. */
export function SessionPictureButton({
  session,
  lines,
  variant,
}: {
  session: Ridden;
  /** Asked for when it is drawn. */
  lines: () => readonly SharedLine[];
} & Pick<ButtonProps, "variant">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant={variant}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Share a picture
      </Button>
      <PictureDialog
        open={open}
        session={session}
        lines={lines}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
