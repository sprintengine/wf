/**
 * Where the avatars of shared sessions stand when several riders were out at
 * one beach (src/SharedSessions.tsx). Far out, those that would cover one
 * another are one mark with a count. Zoomed in to the beach, they stand in a
 * row, so that each can be pressed.
 */
export interface Placed {
  id: string;
  /** On the screen, in pixels. */
  x: number;
  y: number;
}
export interface Mark {
  /** The sessions it stands for, in the order given: one, or a crowd. */
  ids: string[];
  /** Pixels to the right of its own place. */
  shift: number;
}

/** Closer than this, one avatar covers another. */
export const APART = 40;

export function marksOf(placed: readonly Placed[], inARow: boolean): Mark[] {
  const crowds: Placed[][] = [];
  for (const one of placed) {
    const near = crowds.find(
      ([first]) =>
        Math.abs(first.x - one.x) < APART && Math.abs(first.y - one.y) < APART,
    );
    if (near) near.push(one);
    else crowds.push([one]);
  }
  return crowds.flatMap((crowd) =>
    inARow
      ? crowd.map((one, i) => ({
          ids: [one.id],
          // From its own place to its seat in a row centred on the first.
          shift: Math.round(
            crowd[0].x + (i - (crowd.length - 1) / 2) * APART - one.x,
          ),
        }))
      : [{ ids: crowd.map((one) => one.id), shift: 0 }],
  );
}
