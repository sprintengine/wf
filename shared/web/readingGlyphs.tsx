/**
 * The glyph for each reading the site shows, one glyph for one meaning
 * everywhere it is named: the spot page's graphs, their table, their sheet
 * and their key, the finder's cards, the map's dock and About the map. A
 * rider learns each once.
 *
 * One family: lucide's line icons at a stroke of 1.75 on its 24-unit grid,
 * with round ends, and two of the chart's own drawn the same way (the tidal
 * depth, and the current's feathered arrow). Each is in the text's colour.
 *
 * A glyph that stands in for its word carries the word: pass `name`, and it
 * is said to a screen reader and shown on a pointer's hover (`title`), while
 * the drawing itself stays out of the text, so a test or a copy of the page
 * still reads the word. Beside its word (a switch's row, a key, a chip),
 * leave `name` out and it is a picture only.
 *
 * Shared by the map (src/) and the spot page (spot/), which may not import
 * from each other.
 */
import {
  ChartSpline,
  CloudSun,
  Compass,
  Droplet,
  Timer,
  Waves,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

export type Reading =
  | "stars"
  | "wind"
  | "direction"
  | "models"
  | "sky"
  | "rain"
  | "tide"
  | "current"
  | "waves"
  | "period"
  | "swells";

/** Each reading's word: its glyph's name for a screen reader and a hover. */
export const READING_NAME: Record<Reading, string> = {
  stars: "Stars",
  wind: "Wind",
  direction: "Direction",
  models: "Models",
  sky: "Sky",
  rain: "Rain",
  tide: "Tide",
  current: "Current",
  waves: "Waves",
  period: "Period",
  swells: "Swells",
};

/** The stroke of the family, lucide's as the site draws it. */
export const READING_STROKE = 1.75;

/** The star the stars are given by, inked in (the chart's `StarGlyph`). */
export const STAR_PATH =
  "M12 2.5L14.7 8.9L21.5 9.4L16.3 13.8L18 20.5L12 16.9L6.1 20.6L7.7 13.9L2.5 9.5L9.3 8.9Z";

/**
 * The tidal depth: the water's surface, a shelving bed tinted under it, and
 * the height between them (the chart's `TidalDepthGlyph`, the map's Tide).
 */
export function TidalDepthParts() {
  return (
    <>
      <path d="M2.5 6.5C4.5 4.8 6.5 4.8 8.5 6.5S12.5 8.2 14.5 6.5 19 4.8 21.5 6.5" />
      <path
        d="M2.5 21L21.5 15.5V21Z"
        fill="currentColor"
        fillOpacity={0.3}
        stroke="none"
      />
      <path d="M2.5 21L21.5 15.5" />
      <path d="M10 9.5V16.6M7.8 11.7L10 9.5L12.2 11.7M7.8 14.6L10 16.8L12.2 14.6" />
    </>
  );
}

/**
 * The current: the feathered arrow a chart sets a flood stream with, without
 * a rate beside it (the row's figures are the rate).
 */
function CurrentParts() {
  return (
    <>
      <path d="M3 17L17 7M12.6 6.8H17V11.2" />
      <path
        d="M3 17L2.6 13.4M5.6 15.1L5.2 11.5M8.2 13.3L7.8 9.7"
        strokeWidth={1.2}
      />
    </>
  );
}

/** The swells: long rounded backs, one behind another, not the chop of `waves`. */
function SwellParts() {
  return (
    <>
      <path d="M2.5 11C6 11 7 5.5 11 5.5S16.5 11 21.5 11" />
      <path d="M2.5 18.5C6 18.5 7 13 11 13S16.5 18.5 21.5 18.5" />
    </>
  );
}

function StarParts() {
  return <path d={STAR_PATH} fill="currentColor" />;
}

const LUCIDE: Partial<Record<Reading, LucideIcon>> = {
  wind: Wind,
  direction: Compass,
  models: ChartSpline,
  sky: CloudSun,
  rain: Droplet,
  waves: Waves,
  period: Timer,
};

const DRAWN: Partial<Record<Reading, () => ReactNode>> = {
  stars: StarParts,
  tide: TidalDepthParts,
  current: CurrentParts,
  swells: SwellParts,
};

export function ReadingGlyph({
  of,
  size = 16,
  name,
  strokeWidth = READING_STROKE,
  className,
}: {
  of: Reading;
  size?: number;
  /**
   * The word the glyph stands for, where it stands alone: said to a screen
   * reader and shown on hover. Left out beside its word.
   */
  name?: string;
  /**
   * The family's stroke unless said: About the map draws its rail of
   * chart glyphs at 1.5, and these stand in that rail at its stroke.
   */
  strokeWidth?: number;
  className?: string;
}) {
  const Icon = LUCIDE[of];
  const drawing = Icon ? (
    <Icon
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={className}
    />
  ) : (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {DRAWN[of]!()}
    </svg>
  );
  if (!name) return drawing;
  // The word in the text, hidden from sight: a screen reader says it, and
  // the page's text still holds it. The hover's title is the same word.
  return (
    <span
      title={name}
      className="inline-flex shrink-0 items-center align-middle"
    >
      {drawing}
      <span className="sr-only">{name}</span>
    </span>
  );
}
