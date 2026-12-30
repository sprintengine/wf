import { describe, expect, it } from "vitest";
import type { Position } from "../shared/types";
import { sketchOf } from "./sketch";
import { basemapWater, onWaterBy } from "./water";

const lines = (...points: Position[]) => [{ band: 0, points }];
/** Water east of 6.13° west, as off a beach that faces the sun coming up. */
const check = onWaterBy(async ([lon]) => lon > -6.13);

describe("a track on the water", () => {
  it("is one that stays off the land, save for a sandbank", async () => {
    expect(await check(lines([-6.12, 53.35], [-6.08, 53.36]))).toBe(true);
    // 130 m of a bank.
    expect(
      await check(
        lines([-6.1, 53.35], [-6.132, 53.35], [-6.1, 53.351], [-6.08, 53.35]),
      ),
    ).toBe(true);
  });

  it("is not one with the drive home on its end", async () => {
    expect(
      await check(lines([-6.12, 53.35], [-5.8, 53.36], [-6.14, 53.35])),
    ).toBe(false);
    expect(await check(lines([-6.2, 53.35], [-6.21, 53.36]))).toBe(false);
  });

  it("is not known while the coast cannot be read", async () => {
    const away = basemapWater(async () => new Response("", { status: 503 }));
    const quiet = console.error;
    console.error = () => {};
    expect(
      await onWaterBy(away)(lines([-6.1, 53.35], [-6.09, 53.35])),
    ).toBeNull();
    console.error = quiet;
  });
});

it("draws a route in its box, broken where the track is", () => {
  const sketch = sketchOf([
    ...lines([-6.1, 53.3], [-6.1, 53.4]),
    ...lines([-6.1, 53.4], [-6.08, 53.35]),
    ...lines([-6.09, 53.32], [-6.08, 53.33]),
  ]);
  expect(sketch).toMatch(/^M\d/);
  expect(sketch.match(/M/g)).toHaveLength(2);
  const numbers = sketch.match(/[\d.]+/g)!.map(Number);
  expect(Math.min(...numbers)).toBe(0);
  expect(Math.max(...numbers)).toBe(100);
});
