/**
 * The spot from above with a pin in it: where to stand, with the way to face,
 * or, with `onMove`, where the rider stood, which a press on the picture moves.
 */
import { MapPin } from "lucide-react";
import type { KeyboardEvent, MouseEvent } from "react";
import {
  lift,
  loupeFrame,
  type SpotPicture,
} from "../../../shared/web/satellite";
import { useSize } from "../../../shared/web/useSize";
import { Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";

export interface Point {
  lat: number;
  lon: number;
}

const styles = tv({
  slots: {
    frame:
      "relative block h-56 w-full overflow-hidden rounded-surface bg-photo-shade",
    img: "absolute max-w-none",
    view: "pointer-events-none absolute inset-0 size-full fill-chart-magenta/50",
    here: "pointer-events-none absolute size-4 -translate-1/2 rounded-full border-2 border-card bg-chart-magenta",
    pin: "pointer-events-none absolute -translate-x-1/2 -translate-y-full text-chart-magenta",
  },
});

/** How far round the spot the picture shows, metres. */
const SHOWN = 900;
const PIN = 34;
/** The camera's view, drawn: its reach in pixels and half its angle. */
const REACH = 84;
const HALF_VIEW = 28;
const METRES_A_DEGREE = 111_320;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Metres east and north of `from`: flat, which it is over a mile or two. */
export const metresFrom = (from: Point, to: Point) => ({
  east: (to.lon - from.lon) * METRES_A_DEGREE * Math.cos(rad(from.lat)),
  north: (to.lat - from.lat) * METRES_A_DEGREE,
});
const pointAt = (from: Point, east: number, north: number): Point => ({
  lat: from.lat + north / METRES_A_DEGREE,
  lon: from.lon + east / (METRES_A_DEGREE * Math.cos(rad(from.lat))),
});

export function SpotMap({
  spot,
  picture,
  at,
  facing = null,
  here = null,
  onMove,
}: {
  spot: Point & { name: string };
  picture: SpotPicture;
  at: Point;
  facing?: number | null;
  /** Where the rider is now. */
  here?: Point | null;
  onMove?: (to: Point) => void;
}) {
  const s = styles();
  const [ref, size] = useSize<HTMLDivElement>();
  const frame = size
    ? loupeFrame(picture, size.width, size.height, SHOWN)
    : null;
  const scale = frame
    ? picture.metresPerPixel / (frame.image.width / picture.width)
    : 1;
  const { east, north } = metresFrom(spot, at);
  const x = (frame?.cx ?? 0) + east / scale;
  const y = (frame?.cy ?? 0) - north / scale;
  const me = here && metresFrom(spot, here);
  const edge = (side: number) => {
    const a = rad((facing ?? 0) + side * HALF_VIEW);
    return `${x + REACH * Math.sin(a)},${y - REACH * Math.cos(a)}`;
  };

  const inside = (
    <div ref={ref} className="absolute inset-0">
      {frame && (
        <>
          <img
            className={s.img({ className: lift(picture) })}
            style={frame.image}
            src={picture.urls.high}
            alt={onMove ? "" : `Where to stand at ${spot.name}, from above`}
          />
          {facing !== null && (
            <svg className={s.view()} aria-hidden="true">
              <polygon points={`${x},${y} ${edge(-1)} ${edge(1)}`} />
            </svg>
          )}
          {me && frame && (
            <span
              className={s.here()}
              style={{
                left: frame.cx + me.east / scale,
                top: frame.cy - me.north / scale,
              }}
              data-here
            />
          )}
          <MapPin
            className={s.pin()}
            style={{ left: x, top: y }}
            size={PIN}
            strokeWidth={1.75}
            fill="white"
            aria-hidden="true"
            data-pin
          />
        </>
      )}
    </div>
  );
  if (!onMove) return <div className={s.frame()}>{inside}</div>;

  const press = (event: MouseEvent<HTMLButtonElement>) => {
    // A press from the keyboard has no place of its own.
    if (!frame || event.detail === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    onMove(
      pointAt(
        spot,
        (event.clientX - box.left - frame.cx) * scale,
        (frame.cy - event.clientY + box.top) * scale,
      ),
    );
  };
  const nudge = (event: KeyboardEvent) => {
    const by = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[event.key];
    if (!by) return;
    event.preventDefault();
    onMove(pointAt(at, by[0] * 20, by[1] * 20));
  };
  return (
    <Pressable
      className={s.frame()}
      aria-label="Where you filmed it. Press the picture, or use the arrow keys, to move the pin."
      onClick={press}
      onKeyDown={nudge}
    >
      {inside}
    </Pressable>
  );
}
