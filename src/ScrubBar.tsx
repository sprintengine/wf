/**
 * The full chart's foot: one slim line the full width of the map that moves
 * the chart's time, and nothing else (the owner's ruling of 2026-11-28: the
 * chart is the chart alone). The hour in words stands on a playhead that
 * stays still in the middle, and the forecast's hours slide under it; the
 * day is lit, the night dark, the hours gone faded, and now is a red line.
 *
 * With a spot or a point chosen on the chart (`place`), the bar is that
 * place's forecast too: its name on a small tag over the bar's left end,
 * with a button that lets it go, and under the hours a column for every third hour
 * with its stars, wind, sea, sky and tide (src/StripTable.tsx), sliding with
 * them. A point off a spot has the wind alone.
 *
 * The strip is the shared strip of hours (src/TimeStrip.tsx): about sixteen
 * hours across a phone and two days or so across a desk's screen, never a
 * week squeezed in, a notch for every hour, every third hour's figure and
 * the day's name where a day begins. A finger drags the whole forecast under the
 * playhead, one to one and on with the platform's own momentum, and it comes
 * to rest on one of the forecast's hours: the one the map draws. A mouse
 * drags it too, a wheel or a trackpad turns it, and a tap or a click on an
 * hour glides there. The keys step whole hours (Left and Right) and days
 * (with Shift, or Page Up and Page Down).
 *
 * With the hours after dark hidden (Settings, shared/web/afterDark.ts) the
 * strip is the days' lit hours alone, from first light to last over the
 * middle of Ireland, the days side by side with the line between them.
 */
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { Layers3, X } from "lucide-react";
import { Button } from "../ui/Button";
import { Link } from "../ui/Link";
import {
  StripTable,
  StripTableKey,
  tableRows,
  type StripGeometry,
  type StripTableData,
} from "./StripTable";
import { arrowsFree, hourStep } from "./hourKeys";
import { daylightOn } from "./ratings";
import { afterDark, fold, keptShares } from "../shared/web/afterDark";
import {
  clock,
  dayShort,
  dayStep,
  irishDate,
  shownAt,
  shownColumns,
  stripDays,
  timeSpoken,
  type StripColumn,
} from "./strip";
import TimeStrip from "./TimeStrip";
import type { NightHours } from "../force5/src/prefs";
import * as mapCopy from "../copy/map";
import { fill } from "../copy/fillNodes";

/** The night and the days: the middle of Ireland's. */
const IRELAND_MIDDLE = { lat: 53.4, lon: -7.9 };

export interface ScrubBarProps {
  columns: readonly StripColumn[];
  /** The column in hand, on the strip. */
  selected: number;
  onSelect: (at: number) => void;
  now: number;
  nightHours: NightHours;
  /** A model that reaches the hour the map's own does not, and its chip. */
  reachable: { id: string; name: string } | null;
  onShowOnMap: () => void;
  /** The spot or the point chosen on the chart, whose forecast the bar shows. */
  place?: ScrubPlace | null;
  /**
   * The wind of the spots the chart shows, in knots for each column and null
   * in the dark: the strip's day is coloured with it while no place is chosen.
   */
  wind?: readonly (number | null)[];
}

export interface ScrubPlace {
  name: string;
  /** Where it is, said quietly after its name: "Co. Dublin". */
  where?: string;
  /** Its own page, for a spot. */
  href?: string;
  table: StripTableData;
  onClose: () => void;
}

export default function ScrubBar({
  columns: strip,
  selected: stripSelected,
  onSelect: onSelectStrip,
  now,
  nightHours,
  reachable,
  onShowOnMap,
  place = null,
  wind,
}: ScrubBarProps) {
  const table = place?.table ?? null;
  const rows = useMemo(() => (table ? tableRows(table) : []), [table]);
  const under = useCallback(
    (g: StripGeometry) =>
      table ? <StripTable data={table} rows={rows} g={g} /> : null,
    [table, rows],
  );
  const stripAxis = useMemo(() => strip.map((c) => c.validTime), [strip]);

  // The hours after dark, from last light to first, left out where the
  // rider has hidden them: the strip draws the lit columns alone, each day
  // from its first light to its last and the days joined side by side, and
  // the time stops on those alone. Round the clock, every column is a stop.
  const hideNight = nightHours === "hide";
  const hidden = useMemo(
    () =>
      hideNight
        ? afterDark(
            IRELAND_MIDDLE,
            strip.map((c) => c.time),
          )
        : null,
    [hideNight, strip],
  );
  const shown = useMemo(
    () => (hidden ? shownColumns(hidden.map((dark) => !dark)) : null),
    [hidden],
  );
  const stops = useMemo(
    () => (shown ? shown.map((at) => strip[at]) : strip),
    [shown, strip],
  );
  const stopDays = useMemo(() => stripDays(stops), [stops]);
  const stopWind = useMemo(
    () => wind && (shown ? shown.map((at) => wind[at] ?? null) : wind),
    [wind, shown],
  );
  const selected = shown ? shownAt(shown, stripSelected) : stripSelected;
  const onSelect = (at: number) =>
    onSelectStrip(shown ? (shown[at] ?? stripSelected) : at);
  // A time in the hidden night moves on to the next first light, so the
  // playhead and the map's hour agree.
  useEffect(() => {
    if (
      shown &&
      shown[selected] !== undefined &&
      shown[selected] !== stripSelected
    )
      onSelectStrip(shown[selected]);
  }, [shown, selected, stripSelected]);

  // The strip's own timeline where the night is hidden: the forecast's
  // time with the night taken out, the days joined side by side.
  const line = useMemo(
    () =>
      shown && hidden
        ? fold(
            keptShares(
              strip.map((c) => c.time),
              hidden,
            ),
          )
        : undefined,
    [shown, hidden, strip],
  );
  const column = strip[stripSelected];
  /** The times the strip comes to rest on: the columns shown. */
  const stopTimes = useMemo(() => stops.map((c) => c.time), [stops]);

  const shownRef = useRef({ shown, onSelectStrip });
  shownRef.current = { shown, onSelectStrip };
  /**
   * The strip has come to another stop: the map's hour. Not urgent: the
   * strip moves on its own, and the page draws the hour once it can.
   */
  const pick = useCallback((at: number) => {
    const { shown, onSelectStrip } = shownRef.current;
    const to = shown ? shown[at] : at;
    if (to !== undefined) startTransition(() => onSelectStrip(to));
  }, []);

  // Left and Right step the hour wherever the focus is, unless it is in a
  // control whose own keys they are (src/hourKeys.ts); with Shift, a day.
  // A page over the map leaves the bar mounted but inert, and its keys alone.
  const bar = useRef<HTMLDivElement>(null);
  const keyed = useRef({
    selected,
    count: stops.length,
    onSelect,
    stops,
    stopDays,
  });
  keyed.current = { selected, count: stops.length, onSelect, stops, stopDays };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const shift =
        event.shiftKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.key === "ArrowRight" || event.key === "ArrowLeft");
      const step = hourStep(event);
      if ((!step && !shift) || event.defaultPrevented) return;
      if (!arrowsFree(event.target)) return;
      if (bar.current?.closest("[inert]")) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      const { selected, count, onSelect, stops, stopDays } = keyed.current;
      const next = shift
        ? dayStep(
            stops,
            stopDays,
            selected,
            event.key === "ArrowRight" ? 1 : -1,
          )
        : Math.max(0, Math.min(count - 1, selected + step));
      if (next === selected) return;
      keyed.current.selected = next;
      onSelect(next);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  /* ---- what the strip draws ---- */

  const daylight = useMemo(
    () => daylightOn(IRELAND_MIDDLE, stripAxis),
    [stripAxis],
  );
  /**
   * The night's stretches, each from its first dark column to its last. None
   * with the hours after dark hidden: what is left of the dark is the
   * twilight, drawn as the day is.
   */
  const nights = useMemo(() => {
    const out: { from: number; to: number }[] = [];
    if (hideNight) return out;
    strip.forEach((c, at) => {
      if (daylight[at]) return;
      const before = at > 0 ? (strip[at - 1].time + c.time) / 2 : c.time;
      const after =
        at < strip.length - 1 ? (strip[at + 1].time + c.time) / 2 : c.time;
      const last = out[out.length - 1];
      if (last && Math.abs(last.to - before) < 1) last.to = after;
      else out.push({ from: before, to: after });
    });
    return out;
  }, [strip, daylight, hideNight]);
  return (
    <div
      ref={bar}
      className="scrub"
      role="region"
      aria-label={mapCopy.forecastTimeForTheMap}
      tabIndex={-1}
    >
      {reachable && (
        <div className="map-reach" role="status">
          <Button size="sm" className="map-reach-chip" onClick={onShowOnMap}>
            <Layers3 size={13} strokeWidth={1.5} aria-hidden="true" />
            {fill(mapCopy.showNameOnTheMap, { name: reachable.name })}
          </Button>
        </div>
      )}
      {place && (
        <div className="sb-place" data-scrub-place>
          {place.href ? (
            <Link href={place.href}>{place.name}</Link>
          ) : (
            <b>{place.name}</b>
          )}
          {place.where && <span>{place.where}</span>}
          <Button
            variant="quiet"
            size="sm"
            icon
            aria-label={mapCopy.close}
            onClick={place.onClose}
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="sb-strip">
        <TimeStrip
          stops={stopTimes}
          line={line}
          at={selected}
          now={now}
          onPick={pick}
          readout={momentWords}
          nights={nights}
          wind={place ? undefined : stopWind}
          under={rows.length ? under : undefined}
          gutter={
            table && rows.length ? (
              <StripTableKey
                rows={rows}
                units={table.units}
                waveUnits={table.waveUnits}
              />
            ) : undefined
          }
        />
      </div>

      {/* The time, for a keyboard and a screen reader: the strip is the
          slider a finger and a mouse use, and this steps it. Out of sight;
          its focus ring is drawn on the strip. */}
      <input
        type="range"
        className="sr-only sb-time"
        aria-label={mapCopy.forecastTime}
        min={0}
        max={Math.max(0, stops.length - 1)}
        step={1}
        value={selected}
        aria-valuetext={column ? timeSpoken(column.time) : ""}
        onChange={(event) => onSelect(Number(event.target.value))}
        onKeyDown={(event) => {
          // A day at a time with Page Up and Page Down, to the same hour.
          if (event.key !== "PageUp" && event.key !== "PageDown") return;
          event.preventDefault();
          onSelect(
            dayStep(stops, stopDays, selected, event.key === "PageUp" ? 1 : -1),
          );
        }}
      />
    </div>
  );
}

/** "Wed 4 13:40": the playhead's moment, to the nearest ten minutes. */
export function momentWords(time: number): string {
  const rounded = Math.round(time / 600000) * 600000;
  return `${dayShort(rounded)} ${Number(irishDate(rounded).slice(8))} ${clock(rounded)}`;
}
