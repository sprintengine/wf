/**
 * The forecasts that Force 5 works from, as a picture: the next fifteen days left to right,
 * for the wind and for the waves, each stretch in the squares of the forecast
 * that it comes from. The nearer the day, the smaller the squares
 * (force5/src/lead.ts for the wind, `WAVE_SOURCE_PREFERENCE` in
 * force5/src/waves.ts for the waves).
 */
import { Card } from "../../../ui";
import { Patches, type Patch } from "./Patches";

interface Part {
  name: string;
  /** The day it runs to. */
  to: number;
  /** Its squares, in pixels: the finer the forecast, the smaller. */
  cell: number;
}
const WIND: readonly Part[] = [
  { name: "HARMONIE", to: 2.5, cell: 4 },
  { name: "ECMWF", to: 15, cell: 14 },
];
const WAVES: readonly Part[] = [
  { name: "Met Office", to: 2.5, cell: 4 },
  { name: "SWAN", to: 6, cell: 5.6 },
  { name: "IBI", to: 10, cell: 7 },
  { name: "ECMWF", to: 15, cell: 14 },
];
const WIND_FILL = [
  "fill-wind-k05",
  "fill-wind-k09",
  "fill-wind-k10",
  "fill-wind-k15",
  "fill-wind-k20",
  "fill-wind-k25",
] as const;
const WAVE_FILL = [
  "fill-wave-stars-1",
  "fill-wave-stars-2",
  "fill-wave-stars-3",
  "fill-wave-stars-4",
  "fill-wave-stars-5",
] as const;

/** Weather going by, from 0 to 1: made up, the same for every reader. */
const weather = (day: number, y: number, seed: number) =>
  0.5 +
  0.28 * Math.sin(day + seed + y * 1.5) +
  0.22 * Math.sin(day * 2.45 - y * 3.7 + seed * 2);

const patches = (
  parts: readonly Part[],
  fills: readonly string[],
  seed: number,
): Patch[] =>
  parts.map(({ name, to, cell }, i) => {
    const from = i ? parts[i - 1].to : 0;
    return {
      name,
      note: i ? `to day ${to}` : "2½ days",
      share: to - from,
      cell,
      fill: (x, y) => {
        const v = weather(from + x * (to - from), y, seed);
        const n = Math.floor(v * fills.length);
        return fills[Math.max(0, Math.min(fills.length - 1, n))];
      },
    };
  });

export function Detail() {
  return (
    <Card className="grid gap-5" data-force5-days>
      <Patches title="Wind" patches={patches(WIND, WIND_FILL, 1)} />
      <Patches title="Waves" patches={patches(WAVES, WAVE_FILL, 4)} />
    </Card>
  );
}
