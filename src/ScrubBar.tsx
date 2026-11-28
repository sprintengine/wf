/**
 * The full chart's foot: a slim card the full width of the map that moves
 * the chart's time, and nothing else (the owner's ruling of 2026-11-28: the
 * chart is the chart alone). The hour in words stands over a playhead that
 * stays still in the middle, and the forecast's hours slide under it; the
 * hours gone are faded, the night hatched, and now is a red line.
 *
 * The strip is the shared strip of hours (src/TimeStrip.tsx): about eight
 * hours across a phone and a day or so across a desk's screen, never a week
 * squeezed in, a notch for every hour, every third hour's figure and the
 * day's name where a day begins. A finger drags the whole forecast under the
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
  useId,
  useMemo,
  useRef,
} from "react";
import { Layers3 } from "lucide-react";
import { Button } from "../ui/Button";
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
import TimeStrip, { type StripGeometry } from "./TimeStrip";
import type { NightHours } from "../force5/src/prefs";

/** The night and the days: the middle of Ireland's. */
const IRELAND_MIDDLE = { lat: 53.4, lon: -7.9 };

/** The drawing over the notches: the night, the days' lines and now. */
const DRAW_HEIGHT = 14;
/** How far the line at now runs on below the drawing: the notches' row. */
const NOW_BELOW = 14;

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
}

export default function ScrubBar({
  columns: strip,
  selected: stripSelected,
  onSelect: onSelectStrip,
  now,
  nightHours,
  reachable,
  onShowOnMap,
}: ScrubBarProps) {
  const id = useId();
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
  const days = useMemo(() => stripDays(strip), [strip]);

  /** Drawn once for the strip's size, never as the strip moves. */
  const draw = useCallback(
    (g: StripGeometry) => (
      <StripDrawing
        g={g}
        id={id}
        strip={strip}
        nights={nights}
        days={days}
        now={now}
      />
    ),
    [id, strip, nights, days, now],
  );

  return (
    <div
      ref={bar}
      className="scrub"
      role="region"
      aria-label="Forecast time, for the whole chart"
      tabIndex={-1}
    >
      {reachable && (
        <div className="map-reach" role="status">
          <Button size="sm" className="map-reach-chip" onClick={onShowOnMap}>
            <Layers3 size={13} strokeWidth={1.5} aria-hidden="true" />
            Show {reachable.name} on the map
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
          draw={draw}
          drawHeight={DRAW_HEIGHT}
        />
      </div>

      {/* The time, for a keyboard and a screen reader: the strip is the
          slider a finger and a mouse use, and this steps it. Out of sight;
          its focus ring is drawn on the strip. */}
      <input
        type="range"
        className="sr-only sb-time"
        aria-label="Forecast time"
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

/**
 * The drawing along the strip, under its notches: the night hatched, the
 * days' lines, the hours gone faded, and now, a red line the strip's height.
 */
function StripDrawing({
  g,
  id,
  strip,
  nights,
  days,
  now,
}: {
  g: StripGeometry;
  id: string;
  strip: readonly StripColumn[];
  nights: readonly { from: number; to: number }[];
  days: ReturnType<typeof stripDays>;
  now: number;
}) {
  const { x, width } = g;
  const first = strip[0]?.time ?? now;
  const last = strip[strip.length - 1]?.time ?? now;
  const nowX = x(Math.max(first, Math.min(last, now)));
  return (
    <svg width={width} height={DRAW_HEIGHT} aria-hidden="true">
      <defs>
        <pattern
          id={`${id}hatch`}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="5" className="sb-hatch" />
        </pattern>
      </defs>
      {nights.map((n) => (
        <rect
          key={n.from}
          className="sb-night"
          x={x(n.from)}
          y={0}
          width={Math.max(0, x(n.to) - x(n.from))}
          height={DRAW_HEIGHT}
          fill={`url(#${id}hatch)`}
        />
      ))}
      {days.slice(1).map((d) => {
        const at = x(
          strip[d.start].time -
            (strip[d.start].time - strip[d.start - 1].time) / 2,
        );
        return (
          <line
            key={d.date}
            className="sb-day"
            x1={at}
            x2={at}
            y1={0}
            y2={DRAW_HEIGHT}
          />
        );
      })}
      {now > first && (
        <rect
          className="sb-past"
          x={0}
          y={0}
          width={Math.max(0, nowX)}
          height={DRAW_HEIGHT}
        />
      )}
      {now >= first && now <= last && (
        // Down through the notches' row under the drawing, to the figures.
        <line
          className="sb-now-line"
          data-now
          x1={nowX}
          x2={nowX}
          y1={0}
          y2={DRAW_HEIGHT + NOW_BELOW}
        />
      )}
    </svg>
  );
}

/** "Wed 4 13:40": the playhead's moment, to the nearest ten minutes. */
export function momentWords(time: number): string {
  const rounded = Math.round(time / 600000) * 600000;
  return `${dayShort(rounded)} ${Number(irishDate(rounded).slice(8))} ${clock(rounded)}`;
}
