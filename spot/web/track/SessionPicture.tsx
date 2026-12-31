/**
 * A session as a picture to post anywhere: its line on the chart, its figures,
 * the spot and the day. It is drawn here on the device and sent nowhere. The line it is given
 * is the one a rider may share (share.ts `sharedLines`), without the two ends
 * of the track: that is where they parked, or live.
 */
import { useEffect, useState } from "react";
import {
  markOf,
  type SessionFigures,
  type SharedLine,
} from "../../../sessions/shared/types";
import { sessionFigures } from "../../../sessions/shared/words";
import { distanceKm, loadSpots } from "../../../mcp/api/forecast";
import { CopyLink } from "../../../shared/web/ShareDialog";
import { Button, Dialog, Skeleton, type ButtonProps } from "../../../ui";
import { tv } from "../../../ui/tv";
import { source } from "../useSpotForecast";

const styles = tv({
  slots: {
    picture:
      "block h-auto w-full rounded-surface bg-sunken dark:ring-1 dark:ring-line",
    error: "m-0 text-body text-warn",
  },
});

/** A spot further than this from the ride is not where it was. */
const SPOT_KM = 15;
const NAME = "wingfoil-activity.png";

const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Whose the chart is, in its corner. */
const CREDIT = "© OpenStreetMap, OpenMapTiles, EMODnet";

/** The picture with the chart, its line on it, over the plain panel. */
async function onChart(
  png: Blob,
  chart: ImageBitmap,
  left: number,
  ink: string,
): Promise<Blob> {
  const plain = await createImageBitmap(png);
  const canvas = document.createElement("canvas");
  canvas.width = plain.width;
  canvas.height = plain.height;
  const c = canvas.getContext("2d")!;
  c.drawImage(plain, 0, 0);
  c.drawImage(chart, left, 0, plain.width - left, plain.height);
  c.font = `500 16px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign = "right";
  c.fillStyle = ink;
  c.fillText(CREDIT, plain.width - 16, plain.height - 16);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
      "image/png",
    ),
  );
}

/** What of a session is in its picture, beside its line. */
type Ridden = SessionFigures & {
  day: string;
  /** Where a saved one was; for a file just opened it is looked up. */
  spotName?: string | null;
};

/** The riding place the API would give it (sessions/api/router.ts `spotNear`). */
async function spotOf(lines: readonly SharedLine[]): Promise<string | null> {
  if (!lines.length) return null;
  const [lon, lat] = markOf(lines);
  const spots = await loadSpots(source()).catch(() => []);
  const [near] = spots
    .map((spot) => ({ spot, km: distanceKm({ lon, lat }, spot) }))
    .sort((a, b) => a.km - b.km);
  return near && near.km < SPOT_KM ? near.spot.name : null;
}

async function draw(
  session: Ridden,
  lines: readonly SharedLine[],
): Promise<File> {
  // The letters it is written in, which nothing else here needs.
  const { INK, PICTURE, TRACK_LEFT, drawSession } =
    await import("../../../share/shared/pictures");
  const [chart, spot] = await Promise.all([
    import("./TrackMap")
      .then(({ pictureChart }) =>
        pictureChart(lines, PICTURE.width - TRACK_LEFT, PICTURE.height),
      )
      .catch(() => null),
    session.spotName === undefined ? spotOf(lines) : session.spotName,
  ]);
  const picture = drawSession({
    name: spot ?? "Wing foiling",
    day: day.format(Date.parse(session.day)).replace(",", ""),
    figures: sessionFigures(session).map(
      ([name, value, unit]) => [name, value, unit ?? ""] as const,
    ),
    lines,
  });
  const plain = new Blob([await picture.png()], { type: "image/png" });
  const whole = chart
    ? await onChart(plain, chart, TRACK_LEFT, INK["ink-muted"])
    : plain;
  return new File([whole], NAME, { type: "image/png" });
}

function PictureDialog({
  open,
  session,
  lines,
  href,
  onClose,
}: {
  open: boolean;
  session: Ridden;
  lines: () => readonly SharedLine[];
  href?: string;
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
      title="Share your activity"
      onClose={onClose}
      actions={
        url && (
          <>
            {href && (
              <CopyLink
                url={new URL(href, window.location.origin).href}
                variant="outline"
                onFailed={setFailed}
              />
            )}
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
          alt="Your track on the chart, with the spot, the day, and your distance, time and top speed"
          data-session-picture
        />
      ) : (
        !failed && <Skeleton shape="block" className="min-h-40" />
      )}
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
  href,
  variant,
}: {
  session: Ridden;
  /** Asked for when it is drawn. */
  lines: () => readonly SharedLine[];
  /** Its page, while it is on the map for everyone. */
  href?: string;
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
        Share your activity
      </Button>
      <PictureDialog
        open={open}
        session={session}
        lines={lines}
        href={href}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
