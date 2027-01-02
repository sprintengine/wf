import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { lastRead, noteRead } from "../force5/src/lastRead";
import { readForecastJson } from "../force5/src/manifests";
import { onPageReturn, pageVisible } from "../force5/src/pageLife";
import { shouldRevalidate } from "../force5/src/revalidate";
import {
  loadReadingsSquares,
  parseReadings,
  READINGS_PATH,
  staleReadings,
  type LoadedReadings,
  type Readings,
} from "../force5/src/spotReadings";
import { forecastUrl } from "../force5/src/urls";

/**
 * The published readings' pointer, one for the page: the list, the map's pills
 * and the peek all read places from the same run. `none` once it is known that
 * there is no run to read (not published, malformed, or worked out too long
 * ago), and the models are read instead.
 */
interface Held {
  run: Readings | null;
  none: boolean;
}
let held: Held = { run: null, none: false };
const listeners = new Set<() => void>();
function hold(next: Held) {
  if (next.run === held.run && next.none === held.none) return;
  held = next;
  for (const listener of [...listeners]) listener();
}

let checkedAt = 0;
async function check(): Promise<void> {
  checkedAt = Date.now();
  const url = forecastUrl(READINGS_PATH);
  try {
    const response = await fetch(url, {
      cache: "no-cache",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const run = parseReadings(await response.json());
    if (staleReadings(run)) return hold({ run: null, none: true });
    noteRead(url);
    hold({
      run: held.run?.base === run.base ? held.run : run,
      none: false,
    });
  } catch {
    // What is shown stands, a check later; with nothing shown, there is none.
    if (!held.run) hold({ run: null, none: true });
  }
}

/** The readings this browser read last, for the cards to open on, and the newest behind them. */
async function open(): Promise<void> {
  try {
    const last = await lastRead(forecastUrl(READINGS_PATH));
    const run = last && parseReadings(await last.response.json());
    if (run && !staleReadings(run)) hold({ run, none: false });
  } catch {
    // No copy that can be read: the newest, as on a first visit.
  }
  return check();
}

let opened = false;
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!opened) {
    opened = true;
    void open();
    const tick = () => {
      if (
        listeners.size &&
        shouldRevalidate(checkedAt, Date.now(), pageVisible(), false)
      )
        void check();
    };
    // For as long as the page is open, as the store is.
    window.setInterval(tick, 60000);
    onPageReturn(tick);
  }
  return () => void listeners.delete(listener);
}
const snapshot = () => held;
const nowhere = () => () => {};

/**
 * The readings of the places of `squares`, or null until they are in.
 * `missing` where there are none to be had, or a square of them cannot be read:
 * the caller reads the models themselves. While a newer run's squares are on
 * their way the last one read stays.
 */
export function useSpotReadings(squares: readonly string[] | null): {
  run: LoadedReadings | null;
  missing: boolean;
} {
  const key = squares?.length ? [...squares].sort().join(",") : null;
  const { run, none } = useSyncExternalStore(
    key === null ? nowhere : subscribe,
    snapshot,
    snapshot,
  );
  const [loaded, setLoaded] = useState<LoadedReadings | null>(null);
  useEffect(() => {
    if (!run || key === null) return;
    let current = true;
    void loadReadingsSquares(readForecastJson, run, key.split(","))
      // A place in two squares: a run that does not hold together is none.
      .catch(() => ({
        ...run,
        spotReadings: {},
        loaded: [],
        failed: key.split(","),
      }))
      .then((answer) => {
        if (!current) return;
        setLoaded(answer);
        // The run may have been replaced: the next check is now.
        if (answer.failed.length) void check();
      });
    return () => {
      current = false;
    };
  }, [run, key]);
  return useMemo(
    () => ({
      run: loaded,
      missing: key !== null && (none || !!loaded?.failed.length),
    }),
    [loaded, none, key],
  );
}
