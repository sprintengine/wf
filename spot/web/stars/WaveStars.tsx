/**
 * The waves' stars, all of them: every height out at sea with every gap
 * between waves, a square each, and under it what the way they come in and the
 * wind on them do. Rated by force5/src/waveStars.ts, on the face that
 * force5/src/waveFace.ts stands them up to at the beach.
 */
import { useState } from "react";
import { loadPrefs } from "../../../force5/src/prefs";
import { FEET_PER_METRE } from "../../../force5/src/units";
import { faceFigure, faceHeight } from "../../../force5/src/waveFace";
import { waveStars, type WaveHour } from "../../../force5/src/waveStars";
import { Card, StarGlyphs } from "../../../ui";
import { GREEN, Patches, type Patch } from "./Patches";
import { Readout } from "./Readout";
import { StarGrid, type Tick } from "./StarGrid";

type Air = Pick<WaveHour, "windKn" | "windFrom">;
const NO_WIND_READ: Air = { windKn: null, windFrom: null };

const rate = (height: number, period: number, off = 0, air = NO_WIND_READ) =>
  waveStars({ height, period, direction: off, facing: 0, ...air })!;

/** The grid: four squares to the second, and to the foot. */
const FROM_S = 4;
const TO_S = 16;
const FROM_FT = 0.5;
const TO_FT = 8;
const COLS = (TO_S - FROM_S) * 4 + 1;
const ROWS = (TO_FT - FROM_FT) * 4 + 1;
const seconds = (col: number) => FROM_S + col / 4;
const metres = (row: number) => (FROM_FT + row / 4) / FEET_PER_METRE;

export function WaveStars() {
  const [units] = useState(() => loadPrefs().waveUnits);
  const feet = units === "ft";
  const said = (m: number) =>
    feet
      ? `${Number((m * FEET_PER_METRE).toFixed(2))} ft`
      : `${m.toFixed(1)} m`;
  const rowTicks: Tick[] = (feet ? [2, 4, 6, 8] : [0.5, 1, 1.5, 2]).map(
    (n) => ({
      at: ((feet ? n : n * FEET_PER_METRE) - FROM_FT) * 4,
      text: String(n),
    }),
  );
  const words = (height: number, period: number) => {
    const { reasons } = rate(height, period);
    const face = `${faceFigure(faceHeight(height, period), units)} ${units} high when they reach the beach`;
    if (reasons.includes("too-small")) return `Too small: ${face}.`;
    if (reasons.includes("chop")) return `Short chop, ${face}.`;
    if (reasons.includes("small")) return `Small: ${face}.`;
    return `${face[0].toUpperCase()}${face.slice(1)}.`;
  };
  return (
    <StarGrid
      waves
      cols={COLS}
      rows={ROWS}
      stars={(c, r) => rate(metres(r), seconds(c)).stars}
      across="Seconds between waves"
      up={`Height out at sea, ${feet ? "feet" : "metres"}`}
      colTicks={[4, 6, 8, 10, 12, 14, 16].map((n) => ({
        at: (n - FROM_S) * 4,
        text: String(n),
      }))}
      rowTicks={rowTicks}
      labels={[
        { text: "Chop", col: 3, row: 16, cols: 6 },
        { text: "Long, clean swell", col: 40, row: 20, cols: 18, loud: true },
      ]}
      start={[(9 - FROM_S) * 4, (3 - FROM_FT) * 4]}
      label="The wave stars for every height and every gap between waves. None under 6 seconds, then more as the gap grows, to five from 12 seconds. Small waves get fewer."
      readout={(c, r) => {
        const [height, period] = [metres(r), seconds(c)];
        const rated = rate(height, period);
        return (
          <Readout
            title={`${said(height)}, ${Math.round(period)} seconds apart`}
            words={words(height, period)}
          >
            <StarGlyphs
              stars={rated.stars}
              potential={rated.potential}
              rest="faint"
              waves
              size={24}
            />
          </Readout>
        );
      }}
      facts={[
        ["No stars", "under 6 seconds"],
        ["Five stars", "12 seconds or more"],
        [
          "Too small",
          feet ? "under 1 ft at the beach" : "under 0.3 m at the beach",
        ],
      ]}
    />
  );
}

/** What a choice does to an ordinary swell, worked out and not written down. */
function effect(off: number, air: Air) {
  const plain = rate(1.5, 9).stars;
  const { stars } = rate(1.5, 9, off, air);
  if (stars === 0) return "No stars";
  if (stars === plain) return "No change";
  const by = Math.abs(stars - plain);
  return `${stars > plain ? "+" : "−"}${by} star${by === 1 ? "" : "s"}`;
}

/** The whole grid again, small, under one more thing. */
const small = (name: string, off: number, air: Air): Patch => ({
  name,
  note: effect(off, air),
  share: 1,
  cell: 6,
  fill: (x, y) =>
    GREEN[
      rate(
        (FROM_FT + y * (TO_FT - FROM_FT)) / FEET_PER_METRE,
        FROM_S + x * (TO_S - FROM_S),
        off,
        air,
      ).stars
    ],
});

/** Against a beach that faces 0°. */
const ARRIVE = [
  small("Straight in", 0, NO_WIND_READ),
  small("At an angle", 60, NO_WIND_READ),
  small("Past the beach", 110, NO_WIND_READ),
];
const WIND = [
  small("No wind", 0, { windKn: 3, windFrom: 180 }),
  small("Light offshore", 0, { windKn: 10, windFrom: 180 }),
  small("Strong offshore", 0, { windKn: 20, windFrom: 180 }),
  small("Cross-shore", 0, { windKn: 10, windFrom: 90 }),
  small("Onshore", 0, { windKn: 10, windFrom: 0 }),
];

export function WaveChanges() {
  return (
    <Card className="grid gap-5" data-wave-changes>
      <Patches wraps title="How the waves come in" patches={ARRIVE} />
      <Patches wraps title="The wind on the waves" patches={WIND} />
    </Card>
  );
}
