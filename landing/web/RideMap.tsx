/**
 * Keel Beach from above, with the site's own ride circle on it
 * (shared/web/Loupe.tsx): where a rider who holds these angles can ride in a
 * west wind. The last screen of the settings card (landing/web/Rating.tsx).
 */
import { loupeRose } from "../../force5/src/focus";
import { shoreFacing } from "../../force5/src/shoreFacing";
import { DEFAULT_RIDER } from "../../force5/src/stars";
import { Loupe } from "../../shared/web/Loupe";
import { useSize } from "../../shared/web/useSize";

/** Keel's row in the card's list of spots (landing/web/rate.ts). */
const HOUR = { windKn: 26, gustKn: null, from: 270, daylight: true };
/** The circle's radius at most, so that it holds names and no small print. */
const RADIUS = 118;

export function RideMap({ up, down }: { up: number; down: number }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const rider = { ...DEFAULT_RIDER, upwind: up, downwind: down };
  return (
    <div className="ld-ride" ref={ref} data-ride={`${up} ${down}`}>
      <img
        src="/landing/keel.webp"
        alt=""
        fetchPriority="low"
        decoding="async"
      />
      {size && (
        <Loupe
          width={size.width}
          height={size.height}
          cx={size.width / 2}
          cy={size.height / 2}
          r={Math.min(RADIUS, Math.min(size.width, size.height) / 2 - 34)}
          loupe={loupeRose(rider, HOUR, shoreFacing("keel"), "kn")}
          scale={null}
          foot
        />
      )}
    </div>
  );
}
