/**
 * The wind's stars, all of them: every wind with every gust, a square each,
 * and under it what each way of wind does to them. Rated by the site's own
 * arithmetic (force5/src/stars.ts) on the rider's own numbers.
 */
import {
  DIRECTION_KEYS,
  NEVER,
  directionCosts,
  rateHour,
  starsText,
  windBand,
  type DirectionKey,
  type Rider,
} from "../../../force5/src/stars";
import { Card, StarGlyphs } from "../../../ui";
import { DIRECTION_NAME } from "../yourStars";
import { PINK, Patches } from "./Patches";
import { Readout } from "./Readout";
import { StarGrid } from "./StarGrid";

/** The grid's winds and gusts, in knots. */
const FROM_KN = 5;
const WIND_KN = 35;
const GUST_KN = 40;
const COLS = WIND_KN - FROM_KN + 1;
const ROWS = GUST_KN - FROM_KN + 1;

const knots = (value: number) => String(Number(value.toFixed(1)));
const tens = (to: number) =>
  Array.from({ length: Math.floor(to / 10) }, (_, i) => ({
    at: (i + 1) * 10 - FROM_KN,
    text: String((i + 1) * 10),
  }));

export function WindStars({ rider }: { rider: Rider }) {
  const band = windBand(rider);
  const rate = (wind: number, gust: number) =>
    rateHour(
      { windKn: wind, gustKn: gust, from: null, daylight: true },
      { facing: null },
      rider,
    )!;
  const words = (wind: number, gust: number) => {
    const rated = rate(wind, gust);
    const lost = rated.potential - rated.stars;
    if (gust > band.max || rated.session === "too-gusty")
      return "The gusts are too strong.";
    if (wind < band.min) return "The wind is too light.";
    if (rated.stars === 0) return "The wind is too strong.";
    if (lost) return `The gusts take ${lost} star${lost === 1 ? "" : "s"} off.`;
    if (wind > band.sweetHigh) return "Stronger than the sweet spot.";
    if (wind < band.sweetLow) return "Lighter than the sweet spot.";
    return "In the sweet spot.";
  };
  const sweet = band.sweetHigh - band.sweetLow + 1;
  return (
    <StarGrid
      cols={COLS}
      rows={ROWS}
      // A gust is never under the wind it is a gust of.
      stars={(c, r) => (r < c ? null : rate(c + FROM_KN, r + FROM_KN).stars)}
      across="Mean wind, knots"
      up="Gust, knots"
      colTicks={tens(WIND_KN)}
      rowTicks={tens(GUST_KN)}
      labels={[
        {
          text: "Too light",
          col: (band.min - FROM_KN) / 2,
          row: 17,
          cols: band.min - FROM_KN,
        },
        {
          text: "Gusts too strong",
          col: COLS / 2,
          row: (band.max + 1 + GUST_KN) / 2 - FROM_KN,
          cols: COLS,
        },
        {
          text: "Sweet spot",
          col: (band.sweetLow + band.sweetHigh + 1) / 2 - FROM_KN,
          row: band.sweetHigh + 2 - FROM_KN,
          cols: sweet,
          loud: true,
        },
      ]}
      start={[
        Math.round(band.sweetHigh) - 2 - FROM_KN,
        Math.round(band.sweetHigh) + 8 - FROM_KN,
      ]}
      label={`The stars for every wind and gust. None under ${knots(band.min)} knots or with gusts over ${knots(band.max)}. Five from ${knots(band.sweetLow)} to ${knots(band.sweetHigh)} knots, and fewer as the gusts pass ${knots(band.sweetHigh + 5)}.`}
      readout={(c, r) => {
        const [wind, gust] = [c + FROM_KN, r + FROM_KN];
        const rated = rate(wind, gust);
        return (
          <Readout
            title={`${wind} knots, gusting ${gust}`}
            words={words(wind, gust)}
          >
            <StarGlyphs
              stars={rated.stars}
              potential={rated.potential}
              rest="faint"
              size={24}
              label={starsText(rated)}
            />
          </Readout>
        );
      }}
      facts={[
        ["Too light", `under ${knots(band.min)} kn`],
        ["Sweet spot", `${knots(band.sweetLow)}–${knots(band.sweetHigh)} kn`],
        ["Gusts too strong", `over ${knots(band.max)} kn`],
      ]}
    />
  );
}

/** The way each blows, from straight onshore, for its arrow. */
const BLOWS: Record<DirectionKey, number> = {
  onshore: 0,
  crossOn: 50,
  cross: 90,
  crossOff: 130,
  offshore: 180,
};

const costText = (cost: number) =>
  cost >= NEVER
    ? "No stars"
    : cost
      ? `−${cost} star${cost === 1 ? "" : "s"}`
      : "No change";

/** The beach from above, the sea over it, and the wind across the two. */
function Shore({ angle }: { angle: number }) {
  return (
    <svg className="mb-1" width="40" height="40" viewBox="-20 -20 40 40">
      <rect className="fill-sea-1" x="-20" y="-20" width="40" height="20" />
      <rect className="fill-scene-sand" x="-20" width="40" height="20" />
      <path
        className="fill-none stroke-ground"
        transform={`rotate(${-angle})`}
        d="M0 -13V12M-6 6L0 12L6 6"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="fill-none stroke-ink"
        transform={`rotate(${-angle})`}
        d="M0 -13V12M-6 6L0 12L6 6"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The same wind, five ways at the beach: the wind goes up each patch. */
export function DirectionStars({ rider }: { rider: Rider }) {
  const costs = directionCosts(rider);
  return (
    <Card data-direction-stars>
      <Patches
        wraps
        title="Mean wind, from 5 knots at the bottom to 35 at the top"
        high={96}
        patches={DIRECTION_KEYS.map((key) => ({
          name: DIRECTION_NAME[key],
          note: costText(costs[key]),
          share: 1,
          cell: 8,
          mark: <Shore angle={BLOWS[key]} />,
          fill: (_, y) =>
            PINK[
              rateHour(
                {
                  windKn: FROM_KN + y * (WIND_KN - FROM_KN),
                  gustKn: null,
                  from: BLOWS[key],
                  daylight: true,
                },
                { facing: 0 },
                rider,
              )!.stars
            ],
        }))}
      />
    </Card>
  );
}
