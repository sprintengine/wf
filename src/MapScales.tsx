import { PALETTE, windColor } from "../force5/src/weather";
import { FEET_PER_METRE, type WaveUnits } from "../force5/src/units";
import type { MapField } from "../force5/src/mapField";
import { depthScale, foilColours } from "../force5/src/foilDepth";
import { RAIN_STOPS } from "../force5/src/rain";
// The stops alone, not the drawing: that is fetched once a field is on.
import { SKY_NIGHT, SKY_STOPS, WAVE_STOPS } from "../force5/src/fieldStops";
import * as mapGuideCopy from "../copy/mapGuide";
import { say } from "../copy/fill";

/** A ramp's colours, and the words under it, evenly spaced. */
interface Ramp {
  /** What the figures are, before the ramp. */
  unit: string;
  /** The ramp's colours, as a gradient's stops. */
  stops: string;
  /** A few figures under it, spread evenly from end to end. */
  marks: readonly string[];
}

/** A field's legend: a ramp or two, and the whole of it in words. */
interface Legend {
  ramps: readonly Ramp[];
  /** The legend as words, for a screen reader. */
  spoken: string;
}

const percent = (t: number) => `${(t * 100).toFixed(1)}%`;

/** The wind's ramp from calm to 40 kn, generated from PALETTE stop for stop. */
const WIND_TOP = 40;
const windStops = () =>
  [...PALETTE.map(([kn]) => kn).filter((kn) => kn < WIND_TOP), WIND_TOP]
    .map((kn) => `rgb(${windColor(kn).join(" ")}) ${percent(kn / WIND_TOP)}`)
    .join(", ");

/**
 * The wave height's ramp, from the stops the map draws with
 * (force5/src/fieldStops.ts), placed so that each mark stands over its own
 * height: the marks evenly spaced, and the stops between two marks in a
 * straight line between them, as the map mixes them. The stops past the last
 * mark are its "and over".
 */
const WAVE_MARKS = [0, 1, 2, 3, 5] as const;
const waveStops = () => {
  const last = WAVE_MARKS[WAVE_MARKS.length - 1];
  const place = (metres: number) => {
    const k = WAVE_MARKS.findIndex((mark) => mark >= metres);
    if (k <= 0) return 0;
    const a = WAVE_MARKS[k - 1];
    const t = (metres - a) / (WAVE_MARKS[k] - a);
    return (k - 1 + t) / (WAVE_MARKS.length - 1);
  };
  return WAVE_STOPS.filter(({ metres }) => metres <= last)
    .map(({ metres, token }) => `var(${token}) ${percent(place(metres))}`)
    .join(", ");
};

/**
 * The sky's ramp, from the stops the map draws with
 * (force5/src/fieldStops.ts): the night at its start, then the day's sky from
 * a full cover to a clear one. The night holds the first part, under its
 * mark, then lightens into the grey, as a dusk does on the map.
 */
const NIGHT_UNTIL = 0.1;
const CLOUD_FROM = 0.4;
const skyStops = () =>
  [
    `var(${SKY_NIGHT}) 0%`,
    `var(${SKY_NIGHT}) ${percent(NIGHT_UNTIL)}`,
    ...[...SKY_STOPS]
      .reverse()
      .map(
        ({ cloud, token }) =>
          `var(${token}) ${percent(CLOUD_FROM + (1 - CLOUD_FROM) * (1 - cloud / 100))}`,
      ),
  ].join(", ");

/**
 * The tidal depth's ramp, from the scale the map draws the water with
 * (force5/src/foilDepth.ts `depthScale`, its colours the theme's
 * `--map-foil-*`): the foreshore the tide has left in its first quarter, a
 * thin waterline, then the water by how deep it is at this tide, each mark
 * standing over its own depth as the wave height's do. The step at a metre
 * is where a mast clears the bottom.
 */
const TIDE_MARKS = [0, 1, 3, 6] as const;
const DRY_SHARE = 0.25;
const LINE_SHARE = 0.02;
const tideStops = () => {
  const vars = foilColours({ getPropertyValue: (name) => `var(${name})` });
  const place = (metres: number) => {
    const k = TIDE_MARKS.findIndex((mark) => mark >= metres);
    if (k < 0) return 1;
    if (k === 0) return DRY_SHARE;
    const a = TIDE_MARKS[k - 1];
    const t = (metres - a) / (TIDE_MARKS[k] - a);
    return (
      DRY_SHARE + ((1 - DRY_SHARE) * (k - 1 + t)) / (TIDE_MARKS.length - 1)
    );
  };
  return [
    `${vars.dry} 0%`,
    `${vars.dry} ${percent(DRY_SHARE - LINE_SHARE)}`,
    `${vars.line} ${percent(DRY_SHARE - LINE_SHARE)}`,
    `${vars.line} ${percent(DRY_SHARE)}`,
    ...depthScale(vars).map(
      ([metres, colour]) => `${colour} ${percent(place(metres))}`,
    ),
  ].join(", ");
};

/** The rain's ramp, its stops evenly spaced (force5/src/rain.ts). */
const rainStops = () =>
  RAIN_STOPS.map(
    ({ token }, i) => `var(${token}) ${percent(i / (RAIN_STOPS.length - 1))}`,
  ).join(", ");

const LEGENDS: Record<
  Exclude<MapField, "none">,
  (waveUnits: WaveUnits) => Legend
> = {
  wind: () => ({
    ramps: [
      {
        unit: mapGuideCopy.knots2,
        stops: windStops(),
        marks: ["0", "10", "20", "30", "40"],
      },
    ],
    spoken: mapGuideCopy.windInKnotsBlueUnder10,
  }),
  // The wave height's own ramp, the one the finder's cards draw.
  waves: (waveUnits) => {
    const feet = waveUnits === "ft";
    const marks = WAVE_MARKS.map((m) =>
      feet ? Math.round(m * FEET_PER_METRE) : m,
    );
    return {
      ramps: [
        {
          unit: feet ? mapGuideCopy.feet2 : mapGuideCopy.metres2,
          stops: waveStops(),
          marks: marks.map((m, i) =>
            i === marks.length - 1 ? `${m}+` : `${m}`,
          ),
        },
      ],
      spoken: say(mapGuideCopy.waveHeightInFeetOrMetresFaintAt, {
        feetOrMetres: feet ? mapGuideCopy.feet : mapGuideCopy.metres,
        first: marks[1],
        second: marks[2],
        third: marks[3],
        top: marks[4],
      }),
    };
  },
  // The sky by its cloud and the sun, and the rain an hour laid over it.
  weather: () => ({
    ramps: [
      {
        unit: mapGuideCopy.sky,
        stops: skyStops(),
        marks: [mapGuideCopy.night, mapGuideCopy.cloud, mapGuideCopy.clear],
      },
      {
        unit: mapGuideCopy.rain,
        stops: rainStops(),
        marks: ["0.1", "8+ mm/h"],
      },
    ],
    spoken: mapGuideCopy.skyBlackAtNightGreyUnder,
  }),
  // The water over the shallows at this hour's tide, and where it has dried.
  tide: () => ({
    ramps: [
      {
        unit: mapGuideCopy.depth,
        stops: tideStops(),
        marks: [mapGuideCopy.dry, "0", "1 m", "3 m", "6 m+"],
      },
    ],
    spoken: mapGuideCopy.waterDepthAtTheTimeOn,
  }),
};

/** One ramp, upright: its unit over it, the bar from its least at the foot, and its marks beside it. */
function RampBar({ ramp }: { ramp: Ramp }) {
  return (
    <span className="ml-scale">
      <span className="ml-unit" aria-hidden="true">
        {ramp.unit}
      </span>
      <span className="ml-ramp" aria-hidden="true">
        <span
          className="ml-bar"
          style={{ background: `linear-gradient(0deg, ${ramp.stops})` }}
        />
        <span className="ml-marks">
          {ramp.marks.map((mark) => (
            <span key={mark}>{mark}</span>
          ))}
        </span>
      </span>
    </span>
  );
}

/**
 * The map's legend, over its foot (src/MapDock.tsx, and the chart's in
 * src/App.tsx): what the colour on the map means just now. With no field on,
 * nothing: the map is plain. With one, its ramp, upright so that the foot is
 * left to the time (the sky and the rain beside it, for Weather), each with
 * its unit over it and a few figures beside it, evenly spaced, the least at
 * the foot. With a
 * `note`, the field draws nothing at this hour and the note says why ("Sky map
 * to Wed"), quietly, in the ramp's place; for Tide out past the depths' zoom,
 * the shallows' faint glow as a swatch and the note to zoom in. Never a
 * source's name: that is in About the map. A ramp is generated from the
 * colours the map draws with, never restated.
 */
export default function MapScales({
  field,
  note = null,
  waveUnits = "ft",
}: {
  field: MapField;
  note?: string | null;
  waveUnits?: WaveUnits;
}) {
  if (field === "none") return null;
  if (note)
    return (
      <p className="map-legend" data-map-legend={field} data-map-legend-note>
        {field === "tide" && <i className="ml-swatch" aria-hidden="true" />}
        {note}
      </p>
    );
  const legend = LEGENDS[field](waveUnits);
  return (
    <figure
      className="map-legend"
      data-map-legend={field}
      aria-label={legend.spoken}
    >
      {legend.ramps.map((ramp) => (
        <RampBar key={ramp.unit} ramp={ramp} />
      ))}
    </figure>
  );
}
