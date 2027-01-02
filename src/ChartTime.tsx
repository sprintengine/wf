/**
 * The chart's time, at its foot: a line of days, as many in sight as the screen has room for and
 * the rest a scroll on, to the forecast's last (src/WeekScrub.tsx). It has every
 * hour the forecast has, night and day alike, since the chart is read for the
 * weather on its way; where the rider has the hours after dark hidden
 * (Settings) it has each day's from first light to last.
 *
 * Left and Right step the hour wherever the focus is, unless it is in a
 * control whose own keys they are (src/hourKeys.ts); with Shift, a day, which
 * keeps the hour.
 */
import {
  memo,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { NightHours } from "../force5/src/prefs";
import { scrubHours } from "./dayScrub";
import { IRELAND_CENTRE } from "./finder/finder";
import { arrowsFree, hourStep } from "./hourKeys";
import { irishDate, nearestColumn, type StripColumn } from "./strip";
import { hourWords, nearestIndex } from "./stripHours";
import WeekScrub from "./WeekScrub";

function ChartTime({
  strip,
  selected,
  onSelect,
  now,
  nightHours,
}: {
  /** The forecast's hours, in order. */
  strip: readonly StripColumn[];
  /** The one the map shows. */
  selected: number;
  onSelect: (at: number) => void;
  now: number;
  nightHours: NightHours;
}) {
  const time = strip[selected].time;
  const day = irishDate(time);
  /** Each day's hours to choose from, today first. */
  const byDate = useMemo(() => {
    const out = new Map<string, number[]>();
    for (const { time } of strip) {
      const date = irishDate(time);
      const there = out.get(date);
      if (there) there.push(time);
      else out.set(date, [time]);
    }
    if (nightHours === "hide")
      for (const date of out.keys())
        out.set(date, scrubHours(strip, IRELAND_CENTRE, date, now));
    return out;
  }, [strip, nightHours, now]);
  const dates = useMemo(() => [...byDate.keys()], [byDate]);
  const hours = useMemo(() => [...byDate.values()].flat(), [byDate]);
  // Not urgent: the thumb moves on its own, and the page draws the hour once
  // it can.
  const pick = (to: number) =>
    startTransition(() => onSelect(nearestColumn(strip, to)));
  /** The hour `from` on another day, or the nearest that day has. */
  const onDate = (date: string, from: number) => {
    const there = byDate.get(date);
    if (!there?.length) return from;
    const days = Date.parse(date) - Date.parse(irishDate(from));
    return there[nearestIndex(there, from + days)];
  };
  // A time in the hidden night moves to the nearest hour of light, so the
  // thumb and the map agree.
  useEffect(() => {
    if (hours.length && !hours.includes(time))
      onSelect(nearestColumn(strip, hours[nearestIndex(hours, time)]));
  }, [hours, time]);

  // The keys step from the hour last asked for, which the map may not be at yet.
  // Set as the hour is drawn: any later, and a key pressed in between would be
  // put back an hour.
  const asked = useRef(time);
  useLayoutEffect(() => {
    asked.current = time;
  }, [time]);
  const step = (by: -1 | 1, whole: boolean) => {
    const from = asked.current;
    const date = dates[dates.indexOf(irishDate(from)) + by];
    const to = whole
      ? date && onDate(date, from)
      : hours[nearestIndex(hours, from) + by];
    if (!to) return;
    asked.current = to;
    pick(to);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const by = hourStep({ ...keyOf(event), shiftKey: false });
      if (!by || event.defaultPrevented || !arrowsFree(event.target)) return;
      // A page over the map leaves this mounted but inert.
      if (foot.current?.closest("[inert]")) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      stepRef.current(by, event.shiftKey);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (!hours.length) return null;
  return (
    <div
      ref={foot}
      className="chart-time"
      role="group"
      aria-label="Forecast time for the map"
      data-chart-time
      data-map-wall
    >
      <WeekScrub
        hours={hours}
        time={time}
        day={day}
        now={now}
        dates={dates}
        onPick={pick}
        onDay={(date) => pick(onDate(date, time))}
        valueText={(t) => hourWords(t, now)}
      />
    </div>
  );
}

/** A key event's own fields, which a spread leaves behind on its prototype. */
const keyOf = ({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) => ({
  key,
  altKey,
  ctrlKey,
  metaKey,
});

export default memo(ChartTime);
