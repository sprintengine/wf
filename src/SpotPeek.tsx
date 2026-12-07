import { forwardRef, type CSSProperties } from "react";
import { X } from "lucide-react";
import {
  pillContent,
  pillHtml,
  type PillReading,
} from "../force5/src/pillContent";
import type { TideEvent } from "../force5/src/tides";
import { swellText } from "../force5/src/waveFace";
import { waveStars } from "../force5/src/waveStars";
import { speedShort, type Units, type WaveUnits } from "../force5/src/units";
import type { Spot } from "../force5/src/weather";
import { Button } from "../ui/Button";
import { Link } from "../ui/Link";
import { StarGlyphs } from "../ui/StarGlyphs";
import { TidalDepthGlyph } from "./chartGlyphs";
import type { PlaceHour } from "./ratings";
import { clock } from "./strip";

/**
 * The tide at an hour from a place's high and low waters: which way it is
 * going and the next turn ("Rising tide, high 14:20"), or null with none
 * known. It names the tide, as the card's line has no name beside it.
 */
export function tideWords(
  tides: readonly TideEvent[],
  time: number,
): string | null {
  const next = tides.find((t) => Date.parse(t.time) > time);
  if (!next) return null;
  return `${next.kind === "high" ? "Rising" : "Falling"} tide, ${next.kind} ${clock(Date.parse(next.time))}`;
}

/** The wind's line: the arrow, the wind with its unit, and the gust after it. */
function windParts(reading: PillReading, units: Units) {
  const parts = pillContent(
    "none",
    { ...reading, sky: null, rain: null },
    units,
  );
  return parts && reading.gustKn !== null && reading.windKn !== null
    ? { ...parts, sup: `gust ${speedShort(reading.gustKn, units)}` }
    : parts;
}

/**
 * The waves' line: the arrow and the wave's face, as the pill has them, said
 * as a face ("3–4 ft face"); the sea's period goes with its height on the
 * line under it.
 */
function waveParts(reading: PillReading, units: Units, waveUnits: WaveUnits) {
  const parts = pillContent("waves", reading, units, waveUnits);
  return parts && parts.unit
    ? { ...parts, unit: `${parts.unit} face`, sup: null }
    : parts;
}

/** One line's figures, drawn as the pills draw them (force5/src/pillContent.ts). */
function Figures({ html }: { html: string }) {
  return <span className="sp-fig" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** What a line says when there is nothing to show: quiet, and in words. */
function None({ children }: { children: string }) {
  return <span className="sp-none">{children}</span>;
}

/**
 * One spot at the hour the map shows, where no list stands beside the map:
 * its name, a link to its page, then a line each for its wind, waves, weather
 * and tide. On the phone it is a small peek above the dock, opened by a tap
 * on a pill, whose second tap opens the spot (`peek`); on the full chart,
 * wider than a phone, a card beside the ring tapped, a small pointer at it
 * (`card`, placed by force5/src/cardPlace.ts), never over it. The figures are
 * the pills' own, so the card and the finder's pills read alike.
 *
 * No line has a name: each says what it is by its arrow and unit, its sky's
 * glyph, or its words ("ft face", "Rising tide"), and a line with nothing to
 * show says what is missing in words. The wind's stars stand at the end of
 * the wind's line and the wave stars at the end of the waves', each only where
 * the hour earns some, or would but for the gusts or the shore; an hour with
 * no wind stars says so in words, once. The hour itself is not said: it is
 * over the strip of hours or the scrub bar, just below.
 */
const SpotPeek = forwardRef<
  HTMLDivElement,
  {
    spot: Spot;
    hour: PlaceHour | undefined;
    reading: PillReading;
    tides: readonly TideEvent[];
    /** The hour shown. */
    time: number | null;
    units: Units;
    waveUnits: WaveUnits;
    kind: "peek" | "card";
    /** The spot's own page. */
    href: string;
    onClose: () => void;
    /** Where a card stands, and its pointer's side and place. */
    style?: CSSProperties;
    side?: string;
  }
>(function SpotPeek(
  {
    spot,
    hour,
    reading,
    tides,
    time,
    units,
    waveUnits,
    kind,
    href,
    onClose,
    style,
    side,
  },
  ref,
) {
  const stars = hour?.rating && hour.daylight ? hour.rating : null;
  // The wave stars, by day, where the sea is read (force5/src/waveStars.ts).
  const sea = reading.sea;
  const waves =
    sea && !reading.inland && !reading.dark
      ? waveStars({
          height: sea.height,
          period: sea.period,
          direction: sea.direction,
          windFrom: reading.from,
          facing: reading.facing ?? null,
        })
      : null;
  const tide = time === null ? null : tideWords(tides, time);
  const weatherKnown = reading.air !== null || reading.sky !== null;
  return (
    <div
      ref={ref}
      className={`spot-peek is-${kind}`}
      role="group"
      aria-label={spot.name}
      data-spot-peek={spot.id}
      data-side={side}
      style={style}
    >
      <div className="sp-head">
        <div className="sp-name">
          <Link href={href} data-peek-open>
            {spot.name}
          </Link>
          {spot.county && <span>Co. {spot.county}</span>}
        </div>
        <Button
          variant="quiet"
          size="sm"
          icon
          aria-label="Close"
          onClick={onClose}
          data-peek-close
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
      <ul className="sp-lines">
        <li data-peek-line="wind">
          {reading.windKn === null ? (
            <None>Wind not known</None>
          ) : (
            <Figures html={pillHtml(windParts(reading, units))} />
          )}
          {stars && (stars.stars > 0 || stars.potential > stars.stars) ? (
            <StarGlyphs
              stars={stars.stars}
              potential={stars.potential}
              size={12}
              className="sp-stars"
            />
          ) : hour && reading.windKn !== null ? (
            <span className="sp-stars sp-none">
              {hour.daylight ? "No stars" : "Dark"}
            </span>
          ) : null}
        </li>
        <li data-peek-line="waves" className={sea ? "sp-waves" : undefined}>
          {reading.inland ? (
            <None>No sea waves here</None>
          ) : !sea ? (
            <None>Waves not known</None>
          ) : (
            <>
              <Figures html={pillHtml(waveParts(reading, units, waveUnits))} />
              {waves && (waves.stars > 0 || waves.potential > waves.stars) && (
                <StarGlyphs
                  stars={waves.stars}
                  potential={waves.potential}
                  size={10}
                  waves
                  className="sp-stars"
                />
              )}
              <span className="sp-swell" data-peek-swell>
                {swellText(sea.height, sea.period, waveUnits)}
              </span>
            </>
          )}
        </li>
        <li data-peek-line="weather">
          {weatherKnown ? (
            <Figures html={pillHtml(pillContent("weather", reading, units))} />
          ) : (
            <None>Weather not known</None>
          )}
        </li>
        <li data-peek-line="tide">
          {tide ? (
            <span className="sp-fig">
              <TidalDepthGlyph size={16} strokeWidth={1.75} />
              {tide}
            </span>
          ) : (
            <None>No tide here</None>
          )}
        </li>
      </ul>
    </div>
  );
});

export default SpotPeek;
