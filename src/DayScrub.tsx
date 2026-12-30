/**
 * The finder's time picker, at its map's foot (src/MapDock.tsx): the one day
 * the finder shows, from first light to last, and a thumb with the hour on
 * it. The wind by the hour is on the cards; this chooses which hour they and
 * the map show. The day itself is stepped in the list's head, or, where the
 * map has the screen, over the hours here (`days`).
 *
 * It is a native range input the size of the whole track, so a finger, a
 * mouse and a screen reader have the platform's own; what is seen is drawn
 * under it. The thumb follows the finger between the hours, and comes to rest
 * on one the forecast has. The page is told an hour only as the thumb crosses
 * into it.
 */
import {
  memo,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { Slider } from "../ui/Slider";
import { DaySteps } from "./finder/DaySteps";
import { scrubMarks, shareOf } from "./dayScrub";
import { nearestIndex } from "./stripHours";
import { clock } from "./strip";

const HOUR = 3600000;

function DayScrub({
  hours,
  time,
  now,
  onPick,
  valueText,
  days,
  onDay,
}: {
  /** The day's hours the forecast has, in order. */
  hours: readonly number[];
  /** The hour the map shows. */
  time: number;
  now: number;
  onPick: (time: number) => void;
  /** An hour as a screen reader says it: "Today 13:00". */
  valueText: (time: number) => string;
  /** The days to step through and the one shown, over the hours, where no list beside says them. */
  days?: { dates: readonly string[]; day: string } | null;
  onDay: (date: string) => void;
}) {
  /** Where the finger has the thumb, between hours; null at rest. */
  const [held, setHeld] = useState<number | null>(null);
  /** The hour asked of the page, until the page, which draws it when it can,
   *  is at it: the thumb and the keys go on from here meanwhile. */
  const [asked, setAsked] = useState<number | null>(null);
  if (asked !== null && (asked === time || !hours.includes(asked)))
    setAsked(null);
  const settled = asked ?? time;
  const marks = useMemo(() => scrubMarks(hours), [hours]);
  const first = hours[0];
  const last = hours[hours.length - 1];
  const at = held ?? settled;
  const shown = held === null ? settled : hours[nearestIndex(hours, held)];
  const place = (t: number) =>
    ({ "--ds-at": shareOf(hours, t) }) as CSSProperties;

  const tell = (to: number | undefined) => {
    if (to === undefined || to === settled) return;
    setAsked(to);
    onPick(to);
  };
  const move = (to: number) => {
    setHeld(to);
    tell(hours[nearestIndex(hours, to)]);
  };
  const rest = () => setHeld(null);
  const keys = (event: KeyboardEvent) => {
    const from = nearestIndex(hours, settled);
    const to =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? from - 1
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? from + 1
          : event.key === "PageDown"
            ? from - 3
            : event.key === "PageUp"
              ? from + 3
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? hours.length - 1
                  : null;
    if (to === null) return;
    event.preventDefault();
    // The keys belong to the picker here, not to the map behind it.
    event.stopPropagation();
    tell(hours[Math.max(0, Math.min(hours.length - 1, to))]);
  };

  return (
    <div className="day-scrub" data-day-scrub>
      {days && (
        <div className="ds-days">
          <DaySteps dates={days.dates} day={days.day} now={now} onDay={onDay} />
        </div>
      )}
      <div className="ds-hours">
        <i className="ds-track" aria-hidden="true" />
        {now >= first && now <= last && (
          <>
            <i className="ds-gone" style={place(now)} aria-hidden="true" />
            <i
              className="ds-now"
              style={place(now)}
              aria-hidden="true"
              data-now
            />
          </>
        )}
        {marks.map((mark) => (
          <span
            key={mark.time}
            className={`ds-mark${mark.major ? "" : " is-minor"}${Math.abs(mark.time - shown) < HOUR / 2 ? " is-on" : ""}`}
            style={place(mark.time)}
            aria-hidden="true"
          >
            {mark.text}
          </span>
        ))}
        <Slider
          bare
          className="ds-input"
          aria-label="Hour"
          min={first}
          max={last}
          step={60000}
          value={Math.max(first, Math.min(last, at))}
          aria-valuetext={valueText(shown)}
          onChange={move}
          onPointerUp={rest}
          onPointerCancel={rest}
          onBlur={rest}
          onKeyDown={keys}
          data-hour-track
        />
        <b
          className={`ds-thumb${held === null ? "" : " is-held"}`}
          style={place(at)}
          aria-hidden="true"
          data-hour-when
        >
          {clock(shown)}
        </b>
      </div>
    </div>
  );
}

export default memo(DayScrub);
