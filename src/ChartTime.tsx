/**
 * The chart's time, at its foot: the Spot finder's own picker
 * (src/DayScrub.tsx), a slim line with the hour on its thumb between the
 * arrows that step the day. It runs over every hour the forecast has, to its
 * last day, night and day alike, since the chart is read for the weather on
 * its way; where the rider has the hours after dark hidden (Settings) it runs
 * from first light to last. A step of a day keeps the hour.
 *
 * Left and Right step the hour wherever the focus is, unless it is in a
 * control whose own keys they are (src/hourKeys.ts); with Shift, a day.
 */
import { memo, startTransition, useEffect, useMemo, useRef } from "react";
import type { NightHours } from "../force5/src/prefs";
import DayScrub from "./DayScrub";
import { scrubHours } from "./dayScrub";
import { IRELAND_CENTRE } from "./finder/finder";
import { arrowsFree, hourStep } from "./hourKeys";
import { irishDate, nearestColumn, type StripColumn } from "./strip";
import { hourWords, nearestIndex } from "./stripHours";

const DAY = 24 * 3600000;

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
  const dates = useMemo(
    () => [...new Set(strip.map((column) => irishDate(column.time)))],
    [strip],
  );
  const hoursOf = (date: string) =>
    nightHours === "hide"
      ? scrubHours(strip, IRELAND_CENTRE, date, now)
      : strip.map((c) => c.time).filter((t) => irishDate(t) === date);
  const hours = useMemo(() => hoursOf(day), [strip, day, nightHours, now]);
  // Not urgent: the thumb moves on its own, and the page draws the hour once
  // it can.
  const pick = (to: number) =>
    startTransition(() => onSelect(nearestColumn(strip, to)));
  /** The same hour on another day, or the nearest that day has. */
  const pickDay = (date: string) => {
    const there = hoursOf(date);
    const days = Math.round((Date.parse(date) - Date.parse(day)) / DAY);
    if (there.length) pick(there[nearestIndex(there, time + days * DAY)]);
  };
  // A time in the hidden night moves to the nearest hour of light, so the
  // thumb and the map agree.
  useEffect(() => {
    if (hours.length && !hours.includes(time))
      onSelect(nearestColumn(strip, hours[nearestIndex(hours, time)]));
  }, [hours, time]);

  // The keys step from the hour last asked for, which the map may not be at yet.
  const asked = useRef(time);
  useEffect(() => {
    asked.current = time;
  }, [time]);
  const step = (by: -1 | 1, whole: boolean) => {
    const date = irishDate(asked.current);
    const at = dates.indexOf(date);
    if (whole) {
      const there = dates[at + by] ? hoursOf(dates[at + by]) : [];
      if (!there.length) return;
      asked.current = there[nearestIndex(there, asked.current + by * DAY)];
    } else {
      const here = hoursOf(date);
      const next = here[here.indexOf(asked.current) + by];
      const beside = dates[at + by] ? hoursOf(dates[at + by]) : [];
      const to = next ?? (by > 0 ? beside[0] : beside[beside.length - 1]);
      if (to === undefined) return;
      asked.current = to;
    }
    pick(asked.current);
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
      <DayScrub
        hours={hours}
        time={time}
        now={now}
        onPick={pick}
        valueText={(t) => hourWords(t, now)}
        days={{ dates, day }}
        onDay={pickDay}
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
