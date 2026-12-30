/**
 * Donabate beach from above, as the simulator knows it, for the pictures of
 * how Force 5 works (landing/web/HowItWorks.tsx): the seabed that the webcam's
 * engine reads (spot/web/webcam/scenes/donabate/bed-near.png), and the forecast
 * hour's swells bent over it by the engine's own solver.
 *
 * Every picture shows the same square of ground, `VIEW`, which the satellite
 * pictures (public/landing/donabate-low.webp and -high.webp) are cut to.
 */
import type { Swell } from "../../spot/web/webcam/conditions";
import type {
  Grid,
  Solved,
  Train,
} from "../../spot/web/webcam/engine/solver.worker";
import bedBay from "../../spot/web/webcam/scenes/donabate/bed-bay.png";
import bedNear from "../../spot/web/webcam/scenes/donabate/bed-near.png";

/** The seabed's two squares, metres east and north of the beach's own origin. */
const NEAR = { x: 700, y: -200, half: 1600 };
const BAY = { x: 5200, y: -600, half: 7168 };
const CELLS = 512;
/** The square that is shown, in cells of the near seabed. */
const VIEW = { x: 0, y: 110, size: 290 };
/** The pictures' own size in pixels: two to a cell of seabed. */
export const SIZE = VIEW.size * 2;
/** Over this height, metres above the lowest tide, the ground is land. */
export const LAND = 5.2;
/** Degrees between the map grid's north and true north here. */
const TURN = 2.32;

async function heights(url: string): Promise<Float32Array> {
  const image = await createImageBitmap(await (await fetch(url)).blob(), {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELLS;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0);
  const { data } = pen.getImageData(0, 0, CELLS, CELLS);
  return Float32Array.from(
    { length: CELLS * CELLS },
    (_, i) => (data[i * 4] * 256 + data[i * 4 + 1]) / 50 - 100,
  );
}

/** A value between a square grid's cells. */
function between(grid: ArrayLike<number>, n: number, u: number, v: number) {
  const x = Math.min(n - 1.001, Math.max(0, u));
  const y = Math.min(n - 1.001, Math.max(0, v));
  const i = x | 0;
  const j = y | 0;
  const a = x - i;
  const b = y - j;
  const c = j * n + i;
  return (
    (grid[c] * (1 - a) + grid[c + 1] * a) * (1 - b) +
    (grid[c + n] * (1 - a) + grid[c + n + 1] * a) * b
  );
}

/** Calls `each` for every pixel of a picture, with its place on a grid of `n` cells. */
function pixels(n: number, each: (at: number, u: number, v: number) => void) {
  const scale = n / CELLS;
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++)
      each(
        j * SIZE + i,
        (VIEW.x + (i + 0.5) / 2) * scale - 0.5,
        (VIEW.y + (j + 0.5) / 2) * scale - 0.5,
      );
}

const half = (bed: Float32Array, box: typeof NEAR): Grid => {
  const n = CELLS / 2;
  const step = (2 * box.half) / n;
  const small = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = (j * CELLS + i) * 2;
      small[j * n + i] =
        (bed[c] + bed[c + 1] + bed[c + CELLS] + bed[c + CELLS + 1]) / 4;
    }
  return {
    n,
    step,
    x0: box.x - box.half + step / 2,
    y0: box.y + box.half - step / 2,
    bed: small,
  };
};

/** One swell over the ground: how high the water stands is `c` cos wt + `s` sin wt. */
export interface Rolling {
  w: number;
  c: Float32Array;
  s: Float32Array;
}
export interface Ground {
  /** The seabed under each pixel, metres above the lowest tide. */
  bed: Float32Array;
  /** The swells over it at a tide. Only the latest one asked for is answered. */
  roll: (swells: readonly Swell[], tide: number) => Promise<Rolling[]>;
  end: () => void;
}

export async function loadGround(): Promise<Ground> {
  const [near, bay] = await Promise.all([heights(bedNear), heights(bedBay)]);
  const bed = new Float32Array(SIZE * SIZE);
  pixels(CELLS, (at, u, v) => {
    bed[at] = between(near, CELLS, u, v);
  });
  const worker = new Worker(
    new URL("../../spot/web/webcam/engine/solver.worker.ts", import.meta.url),
    { type: "module" },
  );
  worker.postMessage({
    grids: { near: half(near, NEAR), bay: half(bay, BAY) },
  });
  let job = 0;
  return {
    bed,
    end: () => worker.terminate(),
    roll: (swells, tide) =>
      new Promise((done) => {
        const id = ++job;
        const trains = swells.map((swell): Train => {
          const way = ((swell.from + 180 + TURN) * Math.PI) / 180;
          return {
            w: (2 * Math.PI) / swell.t,
            dir: [Math.sin(way), Math.cos(way)],
            a: swell.h / 2,
            ph: 0,
          };
        });
        worker.onmessage = ({ data }: MessageEvent<Solved>) => {
          if (data.id !== id) return;
          const { S, A } = data.out.near;
          const n = CELLS / 2;
          done(
            trains.map(({ w }, k) => {
              const from = (packed: Float32Array[]) =>
                Float32Array.from(
                  { length: n * n },
                  (_, i) => packed[k >> 2][i * 4 + (k & 3)],
                );
              const phase = from(S);
              const height = from(A);
              const c = new Float32Array(SIZE * SIZE);
              const s = new Float32Array(SIZE * SIZE);
              pixels(n, (at, u, v) => {
                const p = between(phase, n, u, v);
                const a = between(height, n, u, v);
                c[at] = a * Math.cos(p);
                s[at] = a * Math.sin(p);
              });
              return { w, c, s };
            }),
          );
        };
        worker.postMessage({ id, tide, trains, wind: 0, from: 0 });
      }),
  };
}
