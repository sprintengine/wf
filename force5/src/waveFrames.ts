// Waves on the map: the wave-height frames of a wave model that publishes
// them, and a reader for the map's Waves layer to draw from. Nothing here
// draws. Two models do, in one format (`WaveFrame`), so one reader serves
// both:
//
// - ECMWF Wave (force5/ingest/fetch_ecmwf_wave.py, weather/ecmwf-wave.json):
//   its 0.25° grid over the ECMWF wind's own box, 30°W to 2°E and 44 to 62°N,
//   at every step of its run, three-hourly to +144 h, then six-hourly to
//   +360 h. Coarse by the shore, but it covers the whole Atlantic the chart
//   shows, fifteen days out.
// - Irish Shelf SWAN (force5/ingest/fetch_mi_swan.py with `--frames`,
//   weather/mi-swan.json): its 0.025° shelf grid over the Ireland crop, every
//   `frameStepHours`, six days out. Fine by the shore, but only round Ireland.
//
// A frame is the sea the model solved at its hour, and wave heights are never
// interpolated between hours (waves.ts, WAVE_MATCH_HOURS). So an hour between
// two frames shows the nearer, and an hour before the run's first frame or
// after its last shows none.
//
// The reader fetches nothing until it is asked, then keeps the pointer for
// five minutes, as the forecast manifests are kept, and every frame it has
// read for as long as the run is the served one: stepping back through the
// hours reads nothing twice. A SWAN frame is some 200 KB of JSON, an ECMWF
// one some 40 KB; each a few KB compressed.
import { runPath } from "./spotData";
import { forecastUrl } from "./urls";
import type { BundleFrame } from "./variables";
import { validateWaveManifest, type WaveManifest } from "./waves";
import type { Grid } from "./weather";
import * as forecastCopy from "../../copy/forecast.js";

/** The wave models whose frames the map can draw. */
export type WaveFrameModel = "ecmwf-wave" | "mi-swan";
export const WAVE_FRAME_MODELS: readonly WaveFrameModel[] = [
  "ecmwf-wave",
  "mi-swan",
];
/**
 * The model read where a caller names none: ECMWF's, whose frames cover the
 * whole of the chart's Atlantic for fifteen days, where SWAN's cover the sea
 * round Ireland for six.
 */
export const DEFAULT_WAVE_FRAME_MODEL: WaveFrameModel = "ecmwf-wave";

export interface WaveFrameSource {
  /** The model's pointer. */
  url: string;
  /**
   * How far the map carries the heights in from the nearest cell the model
   * solved, to reach the coast the chart draws (waveField.ts, carryToCoast):
   * as far as its importer looks for a spot's own wet cell, so the map
   * colours the water wherever a card reads its figure from the model, and
   * no further. SWAN's 0.025° cells are 2-3 km, and it searches 8 km; ECMWF's
   * 0.25° cells are some 16 by 28 km here, the cell by the shore is mostly
   * land to it, and it searches 40 km (fetch_ecmwf_wave.py,
   * `NEAREST_LIMIT_KM`): about a cell and a half north to south.
   */
  coastReachKm: number;
}

export const WAVE_FRAME_SOURCES: Record<WaveFrameModel, WaveFrameSource> = {
  "ecmwf-wave": { url: "weather/ecmwf-wave.json", coastReachKm: 40 },
  "mi-swan": { url: "weather/mi-swan.json", coastReachKm: 8 },
};

/** Whether `value` names a wave model whose frames the map can draw. */
export const isWaveFrameModel = (value: unknown): value is WaveFrameModel =>
  WAVE_FRAME_MODELS.includes(value as WaveFrameModel);

/** The variable the frames carry. */
export const WAVE_FRAME_VARIABLE = "swh";
/** The importers' bound on a published wave height, in metres: ECMWF Wave's (SWAN's is 25). */
export const MAX_WAVE_HEIGHT_M = 30;
/** How long a read pointer is kept before it is asked for again. */
export const WAVE_POINTER_MS = 5 * 60000;

export interface WaveFrame {
  model: string;
  run: string;
  hour: number;
  validTime: string;
  grid: Grid;
  /** Significant wave height in metres, rows north to south; null on land. */
  swh: (number | null)[];
}

/** A wave run that publishes height frames, as the map reads it. */
export type WaveFrameManifest = WaveManifest & {
  grid: Grid;
  frames: BundleFrame[];
};

/**
 * The run, when it publishes wave-height frames on a grid; null when it
 * publishes none (the frameless run of a job without `--frames`).
 */
export function waveFrameManifest(
  manifest: WaveManifest,
): WaveFrameManifest | null {
  const gridded = manifest.frameVariables ?? Object.keys(manifest.variables);
  return manifest.grid &&
    manifest.frames.length &&
    gridded.includes(WAVE_FRAME_VARIABLE)
    ? (manifest as WaveFrameManifest)
    : null;
}

/**
 * Hours between a run's first frames: their own step, or the series'. A run
 * on a ladder (ECMWF's, three-hourly then six-hourly) spaces its later frames
 * further apart.
 */
export const waveFrameStepHours = (manifest: WaveManifest) =>
  manifest.frameStepHours ?? manifest.stepHours;

/**
 * The frame the map shows at `time`: the nearer of the two either side of it
 * (the earlier of two equally near), and none outside the run's frames. The
 * frames are contiguous (the manifest's validator holds them to the run's
 * hours), so this is the nearest within half the step where `time` falls,
 * whether three hours or six.
 */
export function waveFrameAt(
  manifest: WaveFrameManifest,
  time: number,
): BundleFrame | null {
  const frames = manifest.frames;
  const first = Date.parse(frames[0].validTime);
  const last = Date.parse(frames[frames.length - 1].validTime);
  if (!(time >= first && time <= last)) return null;
  let best: BundleFrame | null = null;
  let gap = Infinity;
  for (const frame of frames) {
    const distance = Math.abs(Date.parse(frame.validTime) - time);
    if (distance < gap) {
      best = frame;
      gap = distance;
    }
  }
  return best;
}

/** A frame's URL, beside `model`'s pointer. */
export const waveFrameUrl = (
  base: string,
  frame: BundleFrame,
  model: WaveFrameModel = DEFAULT_WAVE_FRAME_MODEL,
) => forecastUrl(runPath(WAVE_FRAME_SOURCES[model].url, base, frame.url));

/**
 * A frame as published, or an error: this model's, the right run, hour and
 * grid, every cell a height inside the importer's bound (or null), at the
 * run's declared precision.
 */
export function validateWaveFrame(
  frame: WaveFrame,
  manifest: WaveFrameManifest,
  info: BundleFrame,
): WaveFrame {
  const grid = manifest.grid;
  const step = manifest.framePrecision?.[WAVE_FRAME_VARIABLE];
  const onStep = (value: number) =>
    step === undefined ||
    Math.abs(value / step - Math.round(value / step)) < 1e-6;
  const usable = (value: unknown) =>
    value === null ||
    (typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= MAX_WAVE_HEIGHT_M &&
      onStep(value));
  if (
    !frame ||
    typeof frame !== "object" ||
    frame.model !== manifest.model ||
    frame.run !== manifest.run ||
    frame.hour !== info.hour ||
    Date.parse(frame.validTime) !== Date.parse(info.validTime) ||
    frame.grid?.width !== grid.width ||
    frame.grid?.height !== grid.height ||
    !Array.isArray(frame.swh) ||
    frame.swh.length !== grid.width * grid.height ||
    !frame.swh.every(usable)
  )
    throw new Error("Invalid wave frame. Refresh the wave forecast.");
  return frame;
}

/** A frame's heights for drawing: metres per cell, NaN where none is known. */
export function waveHeights(frame: Pick<WaveFrame, "swh">): Float32Array {
  const heights = new Float32Array(frame.swh.length);
  frame.swh.forEach((value, i) => {
    heights[i] = typeof value === "number" ? value : NaN;
  });
  return heights;
}

/** What the map gets for an hour. */
export interface WaveFrameAt {
  /** The run and frame shown, or null where there is nothing to draw. */
  manifest: WaveFrameManifest | null;
  frame: WaveFrame | null;
  /** Why nothing is drawn, for the map's information; null when it is. */
  note: string | null;
}

export interface WaveFrameReader {
  /** The model whose frames this reads. */
  model: WaveFrameModel;
  /** The served run when it publishes wave frames, else null. */
  manifest(): Promise<WaveFrameManifest | null>;
  /** One frame of the run, read once and kept for the run. */
  frame(manifest: WaveFrameManifest, info: BundleFrame): Promise<WaveFrame>;
  /** The frame the map shows at `time`, read on demand. */
  at(time: number): Promise<WaveFrameAt>;
}

/**
 * A reader of `model`'s frames over `read`, which fetches and parses one
 * URL's JSON (and throws on a failed answer). `now` is the clock the
 * pointer's five minutes run on.
 */
export function waveFrameReader(
  read: (url: string) => Promise<unknown>,
  now: () => number = Date.now,
  model: WaveFrameModel = DEFAULT_WAVE_FRAME_MODEL,
): WaveFrameReader {
  const source = WAVE_FRAME_SOURCES[model];
  let pointer: {
    at: number;
    manifest: Promise<WaveFrameManifest | null>;
  } | null = null;
  let kept: { base: string; frames: Map<string, Promise<WaveFrame>> } = {
    base: "",
    frames: new Map(),
  };

  function manifest() {
    if (pointer && now() - pointer.at < WAVE_POINTER_MS)
      return pointer.manifest;
    const read_ = read(forecastUrl(source.url))
      .then((m) => validateWaveManifest(m as WaveManifest))
      // Another model's run at this model's address is no run of this model.
      .then((m) => (m.model === model ? waveFrameManifest(m) : null))
      .catch(() => null);
    pointer = { at: now(), manifest: read_ };
    return read_;
  }

  function frame(run: WaveFrameManifest, info: BundleFrame) {
    // Another run starts afresh: its frames are other files.
    if (kept.base !== run.base) kept = { base: run.base, frames: new Map() };
    const url = waveFrameUrl(run.base, info, model);
    let found = kept.frames.get(url);
    if (!found) {
      const store = kept.frames;
      found = read(url).then((f) =>
        validateWaveFrame(f as WaveFrame, run, info),
      );
      // A failed read is not kept, so the next ask tries again.
      found.catch(() => store.delete(url));
      store.set(url, found);
    }
    return found;
  }

  async function at(time: number): Promise<WaveFrameAt> {
    const run = await manifest();
    if (!run)
      return {
        manifest: null,
        frame: null,
        note: forecastCopy.noWaveMapIsPublishedJust,
      };
    const info = waveFrameAt(run, time);
    if (!info)
      return {
        manifest: run,
        frame: null,
        note: forecastCopy.thereIsNoWaveForecastFor,
      };
    try {
      return { manifest: run, frame: await frame(run, info), note: null };
    } catch {
      return {
        manifest: run,
        frame: null,
        note: forecastCopy.weCouldntLoadTheWavesFor,
      };
    }
  }

  return { model, manifest, frame, at };
}
