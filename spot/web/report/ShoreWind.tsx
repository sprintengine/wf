/**
 * Which way the wind blows, and how it meets the shore, as one small picture:
 * a round patch of the coast from above, north up, the land in grey and the
 * sea in blue, with the wind's arrow across it. An arrow into the land is an
 * onshore wind, one along the line between them is cross-shore, and one out to
 * sea is offshore, and red. A place with no known shore has the arrow alone.
 *
 * Its words ("NW, cross-offshore") are said to a screen reader, and shown
 * under a pointer or for a moment after a tap, as every glyph's are.
 */
import { compass } from "../../../force5/src/weather";
import { SHORE_LABEL, type ShoreAngle } from "../../../force5/src/stars";
import { GlyphSaid } from "../../../shared/web/GlyphName";
import { isOff } from "./said";

export function ShoreWind({
  from,
  facing,
  shore,
  size = 28,
}: {
  /** Where the wind blows from. */
  from: number;
  /** The way the beach looks out to sea, or null where it is not known. */
  facing: number | null;
  shore: ShoreAngle | null;
  size?: number;
}) {
  const off = isOff(shore);
  return (
    <GlyphSaid
      className="align-middle"
      name={shore ? `${compass(from)}, ${SHORE_LABEL[shore]}` : compass(from)}
    >
      <svg
        width={size}
        height={size}
        viewBox="-16 -16 32 32"
        aria-hidden="true"
        className="block"
        data-shore-wind={shore ?? ""}
      >
        {facing !== null && (
          <>
            {/* The sea before the beach and the land behind it, with the
            shoreline left clear between them. */}
            <path
              d="M-15 -1A15 15 0 0 1 15 -1Z"
              transform={`rotate(${facing})`}
              className="fill-depth/65"
            />
            <path
              d="M-15 1A15 15 0 0 0 15 1Z"
              transform={`rotate(${facing})`}
              className="fill-line-strong/35"
            />
          </>
        )}
        <path
          d="M0 9.5V-9.5M-5.5 -4L0 -9.5L5.5 -4"
          transform={`rotate(${from + 180})`}
          className={off ? "stroke-pen-ink" : "stroke-ink"}
          fill="none"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </GlyphSaid>
  );
}
