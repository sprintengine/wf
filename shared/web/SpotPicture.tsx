/**
 * A spot from above, small, with the ride rose on it for an hour: on the spot
 * finder's cards (src/finder/SpotCard.tsx), and wherever the community names
 * a spot (community/web/components/SpotCard.tsx). The spot page's own large
 * one is spot/web/report/PhotoLoupe.tsx.
 */
import { useEffect, useState } from "react";
import { faintRose, loupeRose, roseScale } from "../../force5/src/focus";
import type { Rider } from "../../force5/src/stars";
import type { Units } from "../../force5/src/units";
import { Loupe } from "./Loupe";
import { useSize } from "./useSize";
import { tv } from "../../ui/tv";
import {
  inFrame,
  lift,
  loadSpotPictures,
  spotPicture,
  type SpotPictures,
} from "./satellite";
import { countyName } from "../../site/shared/county";

const styles = tv({
  slots: {
    root: "relative overflow-hidden bg-sea-1",
    image: "absolute inset-0 block size-full object-cover",
  },
});

/** The list of pictures, read once a page; null until it is, and with none published. */
function useSpotPictures(): SpotPictures | null {
  const [pictures, setPictures] = useState<SpotPictures | null>(null);
  useEffect(() => {
    let live = true;
    void loadSpotPictures().then((p) => live && setPictures(p));
    return () => {
      live = false;
    };
  }, []);
  return pictures;
}

/** What the picture needs of a spot. */
export interface PicturedSpot {
  id: string;
  name: string;
  county?: string;
  lat: number;
  lon: number;
  /** The way its shore looks out to sea, in degrees. */
  facing?: number | null;
}

/** What the rose needs of an hour, its speeds in knots. */
export interface PicturedHour {
  windKn: number | null;
  gustKn: number | null;
  from: number | null;
  daylight: boolean;
}

/**
 * The place from above, north up, with the ride rose on it for the hour. No
 * picture published (or one that will not load): the rose on the sea's tint.
 */
export function SpotPicture({
  spot,
  hour,
  rider,
  units,
  className,
}: {
  spot: PicturedSpot;
  hour: PicturedHour | null;
  rider: Rider;
  units: Units;
  className?: string;
}) {
  const s = styles();
  const pictures = useSpotPictures();
  const picture = pictures ? spotPicture(pictures, spot) : null;
  const [failed, setFailed] = useState(false);
  const [ref, size] = useSize<HTMLDivElement>();
  const shown = picture && !failed ? picture : null;
  const place = size && shown ? inFrame(shown, size.width, size.height) : null;
  const short = size ? Math.min(size.width, size.height) : 0;
  // The loupe's distance, where the picture says how far that is, held to
  // a third of the frame so the place around it shows; a third of it with
  // no picture to measure against.
  const r = place
    ? Math.min(
        0.33 * short,
        roseScale(units).metres / place.metresPerScreenPixel,
      )
    : 0.33 * short;
  const loupe =
    hour && hour.windKn !== null
      ? loupeRose(rider, hour, spot.facing ?? null, units)
      : null;
  const faint = hour ? faintRose(rider, hour, spot.facing ?? null) : null;
  return (
    <div
      className={s.root({ className })}
      ref={ref}
      data-spot-picture
      data-rose-from={loupe ? Math.round(loupe.rose.windFrom) : undefined}
    >
      {shown && (
        <img
          className={s.image({ className: lift(shown) })}
          src={shown.urls.high}
          style={place ? { objectPosition: place.position } : undefined}
          width={shown.width}
          height={shown.height}
          alt={
            spot.county
              ? `Satellite view of ${spot.name}, ${countyName(spot.county)}`
              : `Satellite view of ${spot.name}`
          }
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      {size && r > 0 && (
        <Loupe
          width={size.width}
          height={size.height}
          cx={place ? place.x : size.width / 2}
          cy={place ? place.y : size.height / 2}
          r={r}
          loupe={loupe}
          faint={faint}
          scale={null}
          small
          className="pointer-events-none"
        />
      )}
    </div>
  );
}
