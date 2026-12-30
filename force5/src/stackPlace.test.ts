import { describe, expect, it } from "vitest";
import {
  branch,
  circles,
  crowds,
  listTop,
  LOOSE,
  MOST_ROWS,
  opening,
  pageOf,
} from "./stackPlace";

const room = { l: 0, t: 60, r: 390, b: 700 };
const pill = { w: 70, h: 22 };

describe("the circles behind a pill", () => {
  it("are the pill's height and follow on from its right-hand end", () => {
    const two = circles(2, { x: 150, y: 300 }, pill, room);
    expect(two.map((c) => c.size)).toEqual([22, 22]);
    expect(two.map((c) => c.x)).toEqual([37, 50]);
    // Cut by the round of the pill's own end: 24 is its middle.
    expect(two[0].x - 11 + two[0].cut!).toBe(24);
    // And the second by the first.
    expect(two[1].x - 11 + two[1].cut!).toBe(two[0].x);
  });
  it("are three at most", () => {
    expect(circles(9, { x: 150, y: 300 }, pill, room)).toHaveLength(3);
  });
  it("go to the left at the map's right-hand edge, or beside another pill", () => {
    expect(circles(1, { x: 350, y: 300 }, pill, room)[0].x).toBeLessThan(0);
    const other = { l: 190, r: 260, t: 290, b: 312 };
    expect(
      circles(1, { x: 150, y: 300 }, pill, room, [other])[0].x,
    ).toBeLessThan(0);
  });
  it("are fewer where there is room for only some", () => {
    // Room for one on the right, and a pill close on the left.
    const at = { x: 336, y: 300 };
    const other = { l: 240, r: 298, t: 290, b: 312 };
    const some = circles(3, at, pill, room, [other]);
    expect(some).toHaveLength(1);
    expect(some[0].x).toBeGreaterThan(0);
  });
  it("stand on a neighbour before they go off the map", () => {
    const at = { x: 353, y: 300 };
    const other = { l: 240, r: 316, t: 290, b: 312 };
    const all = circles(3, at, pill, room, [other]);
    expect(all).toHaveLength(3);
    expect(all.every((c) => c.x < 0)).toBe(true);
  });
  it("stay on the right where neither side is clear", () => {
    const narrow = { ...room, r: 80 };
    expect(circles(1, { x: 40, y: 300 }, pill, narrow)[0].x).toBeGreaterThan(0);
  });
  it("stand on the spot, whole, where it has no pill", () => {
    const [first, second] = circles(2, { x: 150, y: 300 }, null, room);
    expect(first).toEqual({ x: 0, size: LOOSE, cut: null });
    expect(second.x).toBeGreaterThan(0);
  });
});

describe("the open list", () => {
  it("opens to the right while a whole row fits there, else to the roomier side", () => {
    expect(opening(60, room)).toEqual({ side: 1, wide: 215 });
    expect(opening(360, room)).toEqual({ side: -1, wide: 215 });
    // The middle of a phone: neither fits a whole row, so a narrower one.
    expect(opening(195, room).wide).toBe(150);
  });
  it("is centred on the bullseye, and kept in the room", () => {
    expect(listTop(300, 100, room)).toBe(-50);
    expect(listTop(70, 100, room)).toBe(-2);
    expect(listTop(690, 100, room)).toBe(-98);
  });
  it("shows a page of rows and says how many more there are", () => {
    const items = Array.from({ length: MOST_ROWS + 2 }, (_, i) => i);
    expect(pageOf(items.slice(0, MOST_ROWS), 0).more).toBe(0);
    expect(pageOf(items, 0)).toEqual({ shown: [0, 1, 2, 3], more: 2 });
    expect(pageOf(items, 1)).toEqual({ shown: [4, 5], more: 4 });
    expect(pageOf(items, 2).shown).toEqual([0, 1, 2, 3]);
  });
});

describe("the line to a row", () => {
  it("is straight to a row level with the bullseye", () => {
    expect(branch(0, 1)).toBe("M7 0H37");
    expect(branch(0, -1)).toBe("M-7 0H-37");
  });
  it("splits halfway with every corner round", () => {
    expect(branch(22, 1)).toBe("M7 0H12Q22 0 22 10V12Q22 22 32 22H37");
    expect(branch(-22, -1)).toBe(
      "M-7 0H-12Q-22 0 -22 -10V-12Q-22 -22 -32 -22H-37",
    );
  });
});

it("makes one stack of those that stand on one another", () => {
  const at = (x: number, y = 0) => ({ x, y });
  expect(crowds([at(0), at(10), at(60)])).toEqual([[at(0), at(10)], [at(60)]]);
});
