import { describe, expect, it } from "vitest";
import { cloudFramesAt, meanField, regrid, weightedSum } from "./fieldMix";
import type { BundleFrame } from "./variables";
import type { Grid } from "./weather";

const HOUR = 3600000;
const frames = [0, 3, 6, 15].map(
  (hour) =>
    ({ hour, validTime: new Date(hour * HOUR).toISOString() }) as BundleFrame,
);
const at = (hour: number) =>
  cloudFramesAt(frames, hour * HOUR).map(({ frame, weight }) => [
    frame.hour,
    Number(weight.toFixed(3)),
  ]);
const grid = (width: number, height: number, d: number, west = -10): Grid =>
  ({ width, height, west, north: 54, dx: d, dy: d }) as Grid;

describe("the map's weather mix", () => {
  it("reads a run's cloud at its own step, or between the two either side", () => {
    expect(at(3)).toEqual([[3, 1]]);
    expect(at(4)).toEqual([
      [3, 0.667],
      [6, 0.333],
    ]);
  });
  it("reads none past the run, or across a wide gap", () => {
    expect(at(16)).toEqual([]);
    expect(at(-1)).toEqual([]);
    expect(at(9)).toEqual([]);
  });
  it("adds weighted fields up", () => {
    expect(weightedSum([])).toBeNull();
    expect([
      ...weightedSum([
        { values: Float32Array.of(0, 100), weight: 0.25 },
        { values: Float32Array.of(100, 100), weight: 0.75 },
      ])!,
    ]).toEqual([75, 100]);
  });
  it("brings a coarse field onto a fine grid, unknown off its own", () => {
    const coarse = Float32Array.of(0, 10, 20, 30);
    const fine = regrid(coarse, grid(2, 2, 1), grid(4, 3, 0.5));
    expect([...fine]).toEqual([
      0,
      5,
      10,
      NaN,
      10,
      15,
      20,
      NaN,
      20,
      25,
      30,
      NaN,
    ]);
    // The same grid is the same field.
    expect(regrid(coarse, grid(2, 2, 1), grid(2, 2, 1))).toBe(coarse);
  });
  it("averages each cell over the runs that know it", () => {
    expect([
      ...meanField([
        Float32Array.of(0, NaN, NaN),
        Float32Array.of(50, 40, NaN),
      ]),
    ]).toEqual([25, 40, NaN]);
  });
});
