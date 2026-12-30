/**
 * Where the parts of a stack go (./spotStacks.ts): the circles tucked behind a
 * spot's pill, the side the list opens to, and the line that splits to its
 * rows. Pure: pixels in, pixels out.
 */
import type { Box } from "./pillPlace";

/** The most circles shown before a stack is opened. */
export const MOST_CIRCLES = 3;
/** The most items in the open list at once; the rest are a press away. */
export const MOST_ROWS = 4;
/** A circle with no pill to be the height of. */
export const LOOSE = 26;
/** How far each circle peeks out from the one before it, with no pill. */
const PEEK = 9;
/** Closer than this, two stacks with no pill are one. */
const CROWD = 20;
/** From the bullseye's middle to where the line starts, and to the rows. */
export const LINE_FROM = 7;
export const ROWS_FROM = 37;
/** The widest a row is, and the room worth opening to the right for. */
const ROW_WIDE = 260;
const ROW_ROOM = 215;
/** Kept clear at the map's edge. */
const EDGE = 8;
/** The roundest the line's corners are. */
const BEND = 10;

const hits = (a: Box, b: Box) =>
  a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

export interface Circle {
  /** Its middle, from the pill's middle or the spot. */
  x: number;
  size: number;
  /**
   * The middle of what it is tucked behind, from its own left edge: that
   * circle is cut out of it. Null where it is whole.
   */
  cut: number | null;
}

/**
 * The circles before a stack is opened. Behind a pill each is the pill's
 * height and follows on from its end, so the curves match. They go to the left
 * where the right is off the map or on another pill, and are fewer where there
 * is room for only some; with no room at all they stand on a neighbour before
 * they go off the map. With no pill the first stands on the spot.
 */
export function circles(
  count: number,
  at: { x: number; y: number },
  pill: { w: number; h: number } | null,
  room: Box,
  others: readonly Box[] = [],
): Circle[] {
  const n = Math.min(MOST_CIRCLES, count);
  if (!pill)
    return Array.from({ length: n }, (_, i) => ({
      x: i * PEEK,
      size: LOOSE,
      cut: null,
    }));
  const step = Math.round(pill.h * 0.6);
  const fits = (side: 1 | -1, count: number, clear: boolean) => {
    const near = at.x + (side * pill.w) / 2;
    const far = near + side * count * step;
    const box = {
      l: Math.min(near, far),
      r: Math.max(near, far),
      t: at.y - pill.h / 2,
      b: at.y + pill.h / 2,
    };
    return (
      box.l >= room.l + 2 &&
      box.r <= room.r - 2 &&
      !(clear && others.some((other) => hits(other, box)))
    );
  };
  const sides = [1, -1] as const;
  let side: 1 | -1 | undefined;
  let shown = n;
  for (; shown; shown--)
    if ((side = sides.find((way) => fits(way, shown, true)))) break;
  if (!side) {
    shown = n;
    side = sides.find((way) => fits(way, n, false)) ?? 1;
  }
  const to = side;
  return Array.from({ length: shown }, (_, i) => ({
    x: to * (pill.w / 2 - pill.h / 2 + (i + 1) * step),
    size: pill.h,
    cut: pill.h / 2 - to * step,
  }));
}

/** The side the list opens to, and how wide its rows may be there. */
export function opening(x: number, room: Box): { side: 1 | -1; wide: number } {
  const right = room.r - x - ROWS_FROM - EDGE;
  const left = x - room.l - ROWS_FROM - EDGE;
  const side = right >= ROW_ROOM || right >= left ? 1 : -1;
  return { side, wide: Math.min(ROW_WIDE, side > 0 ? right : left) };
}

/** The list's top from the bullseye: centred on it, and moved to stay in the room. */
export function listTop(y: number, height: number, room: Box): number {
  const top = Math.min(-height / 2, room.b - EDGE - height - y);
  return Math.max(room.t + EDGE - y, top);
}

/**
 * The line to one row: straight out of the bullseye, splitting off halfway
 * and into the row's edge, every corner rounded. The rows share its first
 * part, so together they read as one line that splits.
 */
export function branch(y: number, side: 1 | -1): string {
  const from = side * LINE_FROM;
  const to = side * ROWS_FROM;
  if (Math.abs(y) < 3) return `M${from} 0H${to}`;
  const mid = (from + to) / 2;
  const bend = Math.min(BEND, Math.abs(y) / 2);
  const up = Math.sign(y) * bend;
  const out = side * bend;
  return `M${from} 0H${mid - out}Q${mid} 0 ${mid} ${up}V${y - up}Q${mid} ${y} ${mid + out} ${y}H${to}`;
}

/** The items one page of a list shows, and how many are on the other pages. */
export function pageOf<T>(
  items: readonly T[],
  page: number,
): { shown: readonly T[]; more: number } {
  if (items.length <= MOST_ROWS) return { shown: items, more: 0 };
  const pages = Math.ceil(items.length / MOST_ROWS);
  const first = (page % pages) * MOST_ROWS;
  const shown = items.slice(first, first + MOST_ROWS);
  return { shown, more: items.length - shown.length };
}

/** The stacks with no pill that stand on one another, each with its crowd. */
export function crowds<T extends { x: number; y: number }>(
  loose: readonly T[],
): T[][] {
  const out: T[][] = [];
  for (const one of loose) {
    const near = out.find(
      ([first]) => Math.hypot(first.x - one.x, first.y - one.y) < CROWD,
    );
    if (near) near.push(one);
    else out.push([one]);
  }
  return out;
}
