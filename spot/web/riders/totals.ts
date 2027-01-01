/** What a rider's sessions come to. */
import type { SavedSession } from "../../../sessions/shared/types";

const best = (
  sessions: readonly SavedSession[],
  of: (session: SavedSession) => number,
) =>
  sessions.reduce<SavedSession | null>(
    (top, s) => (of(s) > (top ? of(top) : 0) ? s : top),
    null,
  );
const sum = (
  sessions: readonly SavedSession[],
  of: (session: SavedSession) => number,
) => sessions.reduce((n, s) => n + of(s), 0);

export const totalsOf = (sessions: readonly SavedSession[]) => ({
  km: sum(sessions, (s) => s.km),
  minutes: sum(sessions, (s) => s.minutes),
  jibes: sum(sessions, (s) => s.jibes),
  /** The ones the records were set in. */
  fastest: best(sessions, (s) => s.topKnots ?? 0),
  longest: best(sessions, (s) => s.km),
});

export interface Month {
  /** "2026-12". */
  month: string;
  km: number;
  sessions: number;
}

/** The twelve months up to `today` (YYYY-MM-DD), the empty ones too. */
export function lastMonths(
  sessions: readonly SavedSession[],
  today: string,
): Month[] {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const at = new Date(Date.UTC(year, month - 12 + i, 1));
    const name = at.toISOString().slice(0, 7);
    const then = sessions.filter((s) => s.day.startsWith(name));
    return { month: name, km: sum(then, (s) => s.km), sessions: then.length };
  });
}
