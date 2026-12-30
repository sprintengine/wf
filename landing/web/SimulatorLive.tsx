/**
 * What moves in the landing page's section on Force 5 (./Simulator.tsx): the
 * webcam of Donabate's own page on the real forecast, with a slider through its
 * daylight hours, and the beach from above with the tide or the swells on it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_RIDER } from "../../force5/src/stars";
import { spotSquare } from "../../force5/src/squares";
import { waveBlendHours } from "../../force5/src/waveBlend";
import type { RidingSpot, SpotForecast } from "../../mcp/api/forecast";
import { useWaveBlend } from "../../shared/web/useWaveBlend";
import { waveWeek } from "../../spot/web/report/blends";
import { rainPerHour, rowRain } from "../../spot/web/report/detail";
import {
  HOUR,
  compass,
  dayNames,
  dublinDate,
  dublinHour,
  spotRows,
  tideHeightAt,
  tideTurns,
} from "../../spot/web/spot";
import { hasWind, useSpotForecast } from "../../spot/web/useSpotForecast";
import type { Conditions, Swell } from "../../spot/web/webcam/conditions";
import { WebcamPicture } from "../../spot/web/webcam/WebcamPicture";
import { conditionsAt, webcamOf } from "../../spot/web/webcam/webcams";
import { LAND, SIZE, loadGround, type Ground, type Rolling } from "./ground";

const SPOT = "donabate";
/** How far ahead the slider goes. */
const DAYS = 5;

interface Props {
  onHour: (hour: Conditions) => void;
}

export function LivePicture(props: Props) {
  const state = useSpotForecast(SPOT);
  return state.kind === "ready" && hasWind(state.forecast) ? (
    <Hours spot={state.spot} forecast={state.forecast} {...props} />
  ) : null;
}

/**
 * The hour the slider opens on: the next with the tide well in, so that the
 * first thing seen is water and not a wide, dry beach.
 */
const TIDE_IN = 3;
export function openingHour(
  hours: readonly { time: number; conditions: Pick<Conditions, "tide"> }[],
): number {
  const soon = hours.findIndex(
    ({ time, conditions }) =>
      conditions.tide >= TIDE_IN && time < hours[0].time + 24 * HOUR,
  );
  return Math.max(0, soon);
}

const metres = (m: number) => `${m.toFixed(1)} m`;

function Hours({
  spot,
  forecast,
  onHour,
}: Props & { spot: RidingSpot; forecast: SpotForecast }) {
  const webcam = webcamOf(SPOT)!;
  const [now] = useState(Date.now);
  const squares = useMemo(() => [spotSquare(spot.lat, spot.lon)], [spot]);
  const { blend } = useWaveBlend(squares);
  const hours = useMemo(() => {
    const rows = spotRows(forecast.hours, now, null, DEFAULT_RIDER);
    const sea = waveWeek(rows, blend ? waveBlendHours(blend, spot.id) : null);
    const rain = rainPerHour(forecast.hours);
    const turns = tideTurns(forecast);
    const tideAt = (time: number) => tideHeightAt(turns, time);
    return rows.flatMap((row, i) => {
      if (
        !row.hour.daylight ||
        !row.hour.wind ||
        row.time + row.step * HOUR <= now ||
        row.time > now + DAYS * 24 * HOUR
      )
        return [];
      const conditions = conditionsAt(
        webcam,
        row,
        sea.rows[i],
        rowRain(rain, row),
        tideAt,
      );
      if (!conditions) return [];
      const next = tideAt(row.time + HOUR / 2);
      return {
        time: row.time,
        day: dayNames(dublinDate(row.time), now),
        clock: `${String(dublinHour(row.time)).padStart(2, "0")}:00`,
        wind: row.hour.wind,
        conditions,
        rising: next === null ? null : next > conditions.tide,
      };
    });
  }, [forecast, now, blend, spot, webcam]);
  const [picked, setAt] = useState<number | null>(null);
  const at = picked ?? openingHour(hours);
  const [failed, setFailed] = useState(false);
  const hour = hours[Math.min(at, hours.length - 1)];
  useEffect(() => {
    if (hour) onHour(hour.conditions);
  }, [hour, onHour]);
  if (!hour) return null;

  const { wind, conditions, day, clock } = hour;
  const [first, second] = conditions.swells
    .filter((swell) => swell.h >= 0.05)
    .sort((a, b) => b.h - a.h);
  const figures = [
    {
      name: "Wind",
      value: `${Math.round(wind.wind_kn)} kn`,
      note: `from ${compass(wind.direction_deg)}`,
    },
    ...[first, second].map((swell, i) => ({
      name: i ? "Second swell" : "Main swell",
      value: swell ? metres(swell.h) : "None",
      note: swell
        ? `every ${Math.round(swell.t)} s from ${compass(swell.from)}`
        : "",
    })),
    {
      name: "Tide",
      value: metres(conditions.tide),
      note: hour.rising === null ? "" : hour.rising ? "coming in" : "going out",
    },
  ];
  const last = hours.length - 1;
  const starts = hours.flatMap(({ day }, i) =>
    i && hours[i - 1].day.date === day.date ? [] : [{ i, day }],
  );
  return (
    <>
      {!failed && (
        <div className="ld-sim-picture">
          <WebcamPicture
            webcam={webcam}
            conditions={conditions}
            wind={{
              kn: wind.wind_kn,
              gust: wind.gust_kn,
              from: wind.direction_deg,
            }}
            when={`${day.short} ${clock}`}
            onFail={() => setFailed(true)}
          />
        </div>
      )}
      <div className="ld-sim-panel">
        <div className="ld-hours">
          <input
            type="range"
            min={0}
            max={last}
            value={Math.min(at, last)}
            aria-label="Hour of the forecast"
            aria-valuetext={`${day.full}, ${clock}`}
            onChange={(event) => setAt(Number(event.target.value))}
          />
          <div className="ld-hours-days">
            {starts.map(({ i, day }, k) => (
              <button
                key={i}
                type="button"
                aria-pressed={day.date === hour.day.date}
                style={{ flexGrow: (starts[k + 1]?.i ?? last + 1) - i }}
                onClick={() => {
                  const end = (starts[k + 1]?.i ?? last + 1) - 1;
                  const noon = hours.findIndex(
                    (h, j) => j >= i && dublinHour(h.time) >= 12,
                  );
                  setAt(k && noon >= i && noon <= end ? noon : i);
                }}
              >
                {day.short}
              </button>
            ))}
          </div>
        </div>
        <dl className="ld-figures" data-sim-figures>
          {figures.map(({ name, value, note }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                <b>{value}</b> {note}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

/* ---------------------------------------------------- the beach from above */

/** The one seabed, for both pictures of it. */
let ground: Promise<Ground> | null = null;

/** The theme's colours, as a picture's pixels take them. */
function inks(el: Element) {
  const style = getComputedStyle(el);
  const ink = (name: string) => {
    const hex = style.getPropertyValue(`--color-landing-${name}`).trim();
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  return {
    sand: ink("paper"),
    edge: ink("snow"),
    shallow: ink("sky"),
    mid: ink("sea-lit"),
    deep: ink("sea"),
  };
}
type Inks = ReturnType<typeof inks>;
type Ink = number[];
const mix = (a: Ink, b: Ink, t: number) => a.map((v, i) => v + (b[i] - v) * t);

const STEP = 0.05;
/** The colour and the cover of each depth, from `TOP` metres dry down. */
const TOP = -6;
function depthScale({ sand, edge, shallow, mid, deep }: Inks) {
  const scale = new Uint8ClampedArray(400 * 4);
  for (let i = 0; i < 400; i++) {
    const d = TOP + i * STEP;
    const colour =
      d < 0
        ? sand
        : d < 0.12
          ? edge
          : d < 1.5
            ? mix(edge, shallow, 0.4 + 0.4 * d)
            : d < 5
              ? mix(shallow, mid, (d - 1.5) / 3.5)
              : mix(mid, deep, Math.min(1, (d - 5) / 5));
    scale.set([...colour, d < 0 ? 70 : 245], i * 4);
  }
  return scale;
}

/** The water at a tide, coloured by its depth, over lines at each metre of the seabed. */
function drawSeabed(
  data: Uint8ClampedArray,
  bed: Float32Array,
  lines: Uint8Array,
  scale: Uint8ClampedArray,
  tide: number,
) {
  for (let i = 0; i < bed.length; i++) {
    const o = i * 4;
    if (bed[i] > LAND) {
      data[o + 3] = 0;
      continue;
    }
    const q =
      Math.min(399, Math.max(0, Math.round((tide - bed[i] - TOP) / STEP))) * 4;
    const lift = lines[i];
    data[o] = scale[q] + lift;
    data[o + 1] = scale[q + 1] + lift;
    data[o + 2] = scale[q + 2] + lift;
    data[o + 3] = scale[q + 3];
  }
}

/** How much lighter each pixel is for the line of a whole metre through it. */
function metreLines(bed: Float32Array) {
  const lines = new Uint8Array(bed.length);
  for (let i = 0; i < bed.length - SIZE - 1; i++) {
    const h = Math.floor(bed[i]);
    if (h !== Math.floor(bed[i + 1]) || h !== Math.floor(bed[i + SIZE]))
      lines[i] = 46;
  }
  return lines;
}

/** The swells at a moment: light on the crests, dark in the troughs. */
function drawWaves(
  data: Uint8ClampedArray,
  bed: Float32Array,
  rolling: readonly Rolling[],
  tide: number,
  seconds: number,
  { shallow, mid, deep, edge }: Inks,
) {
  const turns = rolling.map(({ w, c, s }) => ({
    c,
    s,
    cos: Math.cos(w * seconds),
    sin: Math.sin(w * seconds),
  }));
  // The picture is of the waves' shape, so it is as strong for a small sea.
  let most = 0;
  for (let i = 0; i < bed.length; i += 97)
    if (tide - bed[i] > 4)
      most = Math.max(
        most,
        rolling.reduce((sum, { c, s }) => sum + Math.hypot(c[i], s[i]), 0),
      );
  for (let i = 0; i < bed.length; i++) {
    const o = i * 4;
    const depth = tide - bed[i];
    if (depth <= 0) {
      data[o + 3] = 0;
      continue;
    }
    let height = 0;
    for (const { c, s, cos, sin } of turns) height += c[i] * cos + s[i] * sin;
    const v = Math.max(-1, Math.min(1, height / (most || 1)));
    const from = v < 0 ? deep : mid;
    const to = v < 0 ? mid : depth < 1.6 ? edge : shallow;
    const t = v < 0 ? 1 + v : v;
    for (let k = 0; k < 3; k++) data[o + k] = from[k] + (to[k] - from[k]) * t;
    data[o + 3] = Math.min(245, depth * 600);
  }
}

/**
 * The swells that the picture shows: those long enough for its pixels, or the
 * longest where the sea is all short, or a small one where it is flat.
 */
export function swellsShown(swells: readonly Swell[]): Swell[] {
  const real = swells.filter(({ h }) => h >= 0.05);
  const long = real.filter(({ t }) => t >= 5).slice(0, 4);
  if (long.length) return long;
  return real.length
    ? [real.reduce((a, b) => (b.t > a.t ? b : a))]
    : [{ h: 0.05, t: 8, from: 100 }];
}

const TIDE = { low: 0.9, high: 4.1, seconds: 14 };

export function GroundPicture({
  kind,
  hour,
}: {
  kind: "seabed" | "waves";
  hour: Conditions | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const sea = kind === "waves" ? hour : null;
  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen || (kind === "waves" && !sea)) return;
    let ended = false;
    let onScreen = false;
    let frame = 0;
    let draw: ((seconds: number) => void) | null = null;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const image = pen.createImageData(SIZE, SIZE);
    // About 24 pictures a second: the page's own scrolling comes first.
    let last = -1000;
    const tick = (ms: number) => {
      frame = 0;
      if (ended || !draw) return;
      if (ms - last > 40) {
        last = ms;
        draw(still.matches ? 0 : ms / 1000);
        pen.putImageData(image, 0, 0);
        element.dataset.drawn = "true";
      }
      if (onScreen && !still.matches) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame && draw) frame = requestAnimationFrame(tick);
    };
    const eye = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) wake();
    });
    eye.observe(element);
    still.addEventListener("change", wake);
    void (async () => {
      try {
        const { bed, roll } = await (ground ??= loadGround());
        const colours = inks(element);
        if (sea) {
          const swells = swellsShown(sea.swells);
          const rolling = await roll(swells, sea.tide);
          draw = (seconds) =>
            drawWaves(image.data, bed, rolling, sea.tide, seconds, colours);
        } else {
          const lines = metreLines(bed);
          const scale = depthScale(colours);
          const { low, high, seconds: long } = TIDE;
          draw = (seconds) => {
            const part = (1 - Math.cos((seconds / long) * 2 * Math.PI)) / 2;
            const tide = low + (high - low) * part;
            drawSeabed(image.data, bed, lines, scale, tide);
            if (tag.current) tag.current.textContent = `Tide ${metres(tide)}`;
          };
        }
        if (!ended) wake();
      } catch (error) {
        // The satellite picture under it is enough.
        console.error(error);
      }
    })();
    return () => {
      ended = true;
      cancelAnimationFrame(frame);
      eye.disconnect();
      still.removeEventListener("change", wake);
    };
  }, [kind, sea]);
  return (
    <>
      <canvas ref={canvas} width={SIZE} height={SIZE} data-ground={kind} />
      {kind === "seabed" && <span className="ld-step-tag" ref={tag} />}
    </>
  );
}
