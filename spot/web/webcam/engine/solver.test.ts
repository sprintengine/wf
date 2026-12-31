import { beforeAll, describe, expect, it } from "vitest";
import type { Grid, Solved } from "./solver.worker";

/** A straight beach: land to the west, the sea deepening to the east. */
const beach = (half: number): Grid => {
  const n = 64,
    step = (2 * half) / n,
    bed = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      bed[j * n + i] = Math.max(-20, 6 - (i - 8) * step * 0.02);
  return { n, x0: -half, y0: half, step, bed };
};
const LAND = 270,
  SEA = 90;

let answer: Solved;
const solve = (from: number) => {
  self.onmessage!({
    data: {
      id: 1,
      tide: 3,
      wind: 8,
      from,
      trains: [{ w: (2 * Math.PI) / 17, dir: [-1, 0], a: 0.05, ph: 0 }],
    },
  } as MessageEvent);
  return answer;
};
const row = (values: Float32Array, stride = 1) =>
  Array.from({ length: 64 }, (_, i) => values[(32 * 64 + i) * stride]);

beforeAll(async () => {
  Object.assign(globalThis, {
    self: { postMessage: (data: Solved) => (answer = data) },
  });
  await import("./solver.worker");
  self.onmessage!({
    data: { grids: { near: beach(1600), bay: beach(3200) } },
  } as MessageEvent);
});

describe("the sea off a beach", () => {
  it("is calm by the shore and rougher further out in a wind off the land", () => {
    const chop = row(solve(LAND).sea).filter((h) => h > 0);
    expect(chop[1]).toBeLessThan(0.12);
    expect(chop.at(-1)).toBeGreaterThan(chop[1] * 2);
    expect(chop).toEqual([...chop].sort((a, b) => a - b));
  });

  it("is as rough by the shore as further out in a wind off the sea", () => {
    const chop = row(solve(SEA).sea).filter((h) => h > 0);
    expect(chop[1]).toBeCloseTo(chop.at(-1)!, 5);
  });

  it("brings the swell in to the beach whichever way the wind blows", () => {
    for (const from of [LAND, SEA]) {
      const phase = row(solve(from).out.near.S[0], 4).slice(30, 60);
      // A crest reaches a place later the nearer it is to the land.
      expect(phase).toEqual([...phase].sort((a, b) => b - a));
      expect(phase[0]).toBeGreaterThan(phase.at(-1)!);
    }
  });
});
