/**
 * The chart's line of days (src/ChartTime.tsx): as many as the screen is wide enough for (three on a phone),
 * each under its name, and the rest of the forecast a scroll further on. The
 * thumb says the day and hour the map shows, and the arrows at either end, where
 * there is room for them, step a day.
 *
 * The thumb is dragged to another hour, and held at an end it pulls the days
 * along with it. Anywhere else a swipe, a wheel or a mouse's drag scrolls the
 * days and leaves the map's hour alone. A press on the line goes to the hour
 * there, and on a day's name to that day, at the same hour.
 *
 * Under it is a native range input over every hour, which the keys and a
 * screen reader use. It takes no pointer: as wide as a fortnight, it would take
 * every swipe for a drag.
 */
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Slider } from "../ui/Slider";
import { DaySteps, dayWords } from "./finder/DaySteps";
import { NEAR_DAYS } from "./finder/finder";
import { clock, dayShort } from "./strip";
import { nearestIndex } from "./stripHours";
import { edgePull, weekDays } from "./weekScrub";

/** How near an end the held thumb pulls the days along. */
const EDGE = 32;
/** How far inside the ends the thumb comes to rest: all of it in sight. */
const CLEAR = 64;
/** A mouse that moves less than this has pressed, not dragged. */
const SLOP = 4;
/** How far down the bar a day's name runs, above the line (src/map.css). */
const NAME = 22;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function WeekScrub({
  hours,
  time,
  now,
  dates,
  day,
  onPick,
  onDay,
  valueText,
}: {
  /** Every hour there is to choose, in order. */
  hours: readonly number[];
  /** The hour the map shows, and its day. */
  time: number;
  day: string;
  now: number;
  /** The forecast's days, today first. */
  dates: readonly string[];
  onPick: (time: number) => void;
  onDay: (date: string) => void;
  /** An hour as a screen reader says it: "Today 13:00". */
  valueText: (time: number) => string;
}) {
  /** Where the finger has the thumb, between hours; null at rest. */
  const [held, setHeld] = useState<number | null>(null);
  /** The hour asked of the page, until the page, which draws it when it can,
   *  is at it: the thumb and the keys go on from here meanwhile. */
  const [asked, setAsked] = useState<number | null>(null);
  if (asked !== null && (asked === time || !hours.includes(asked)))
    setAsked(null);
  const settled = asked ?? time;
  const at = held ?? settled;
  const shown = held === null ? settled : hours[nearestIndex(hours, held)];
  const week = useMemo(() => weekDays(dates), [dates]);
  const first = hours[0];
  const last = hours[hours.length - 1];
  const share = (t: number) => (t - week.from) / (week.to - week.from);
  const place = (t: number) => ({ "--wk-at": share(t) }) as CSSProperties;
  const shownAt = Math.max(
    0,
    week.days.filter((d) => d.from <= shown).length - 1,
  );

  const scroller = useRef<HTMLDivElement>(null);
  /** The days themselves, from the first midnight to the last. */
  const span = useRef<HTMLDivElement>(null);

  const tell = (to: number) => {
    if (to === settled) return;
    setAsked(to);
    onPick(to);
  };
  const timeAt = (clientX: number) => {
    const box = span.current!.getBoundingClientRect();
    const along = (clientX - box.left) / box.width;
    const to = week.from + along * (week.to - week.from);
    return Math.max(first, Math.min(last, to));
  };

  // The thumb, dragged. A frame at a time, since held still at an end it still
  // moves: the days run on under it.
  const drag = useRef({ x: 0, off: 0, frame: 0, last: 0 });
  const follow = useRef((_at: number) => {});
  follow.current = (at) => {
    const el = scroller.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const pull = edgePull(drag.current.x - box.left, box.width, EDGE);
    // A browser that drops frames moves as far in the next one it draws.
    if (pull) el.scrollLeft += pull * Math.min(100, at - drag.current.last);
    drag.current.last = at;
    const to = timeAt(drag.current.x - drag.current.off);
    setHeld(to);
    tell(hours[nearestIndex(hours, to)]);
    drag.current.frame = requestAnimationFrame((at) => follow.current(at));
  };
  useEffect(() => () => cancelAnimationFrame(drag.current.frame), []);
  const grab = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelAnimationFrame(drag.current.frame);
    drag.current = {
      x: event.clientX,
      off: event.clientX - (box.left + box.width / 2),
      last: performance.now(),
      frame: requestAnimationFrame((at) => follow.current(at)),
    };
    setHeld(settled);
  };
  const drop = () => {
    cancelAnimationFrame(drag.current.frame);
    setHeld(null);
  };

  // A mouse drags the days as a finger swipes them, which a browser does not
  // do for it.
  const pan = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const panStart = (event: PointerEvent) => {
    pan.current =
      event.pointerType === "mouse" && event.button === 0
        ? {
            x: event.clientX,
            left: scroller.current!.scrollLeft,
            moved: false,
          }
        : null;
  };
  const panMove = (event: PointerEvent<HTMLElement>) => {
    const from = pan.current;
    if (!from || !(event.buttons & 1)) return;
    const by = event.clientX - from.x;
    if (!from.moved && Math.abs(by) < SLOP) return;
    if (!from.moved) event.currentTarget.setPointerCapture(event.pointerId);
    from.moved = true;
    scroller.current!.scrollLeft = from.left - by;
  };
  const press = (event: MouseEvent) => {
    const target = event.target as Element;
    if (pan.current?.moved || target.closest("[data-hour-when]")) return;
    // A day is as tall as the bar: its upper part is its name.
    const named = target.closest<HTMLElement>("[data-week-day]");
    const over = event.clientY - span.current!.getBoundingClientRect().top;
    if (named && over < NAME) onDay(named.dataset.weekDay!);
    else tell(hours[nearestIndex(hours, timeAt(event.clientX))]);
  };

  // A wheel turned over the days runs along them.
  useEffect(() => {
    const el = scroller.current!;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX))
        return;
      event.preventDefault();
      el.scrollLeft += event.deltaY * (event.deltaMode ? 16 : 1);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  // The thumb stays in sight: an hour chosen off the bar's ends brings its day
  // in. Scrolled away by hand it is left there.
  const settledOnce = useRef(false);
  const reveal = useRef((_smooth: boolean) => {});
  reveal.current = (smooth) => {
    const el = scroller.current!;
    const x =
      span.current!.offsetLeft + share(settled) * span.current!.offsetWidth;
    const clear = Math.min(CLEAR, el.clientWidth / 3);
    const left = Math.max(
      x + clear - el.clientWidth,
      Math.min(x - clear, el.scrollLeft),
    );
    if (Math.abs(left - el.scrollLeft) > 1)
      el.scrollTo({ left, behavior: smooth && !calm() ? "smooth" : "instant" });
  };
  const resting = held === null;
  useLayoutEffect(() => {
    if (!resting) return;
    reveal.current(settledOnce.current);
    settledOnce.current = true;
  }, [settled, resting]);
  useEffect(() => {
    const resized = () => reveal.current(false);
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);

  const keys = (event: KeyboardEvent) => {
    const from = nearestIndex(hours, settled);
    const along =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -1
          : 0;
    // A day at a time, as Shift with an arrow is with nothing focused.
    const days =
      event.key === "PageUp"
        ? 1
        : event.key === "PageDown"
          ? -1
          : event.shiftKey
            ? along
            : 0;
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? hours.length - 1
          : along
            ? from + along
            : null;
    if (to === null && !days) return;
    event.preventDefault();
    // The keys belong to the picker here, not to the map behind it.
    event.stopPropagation();
    if (days) {
      const there = dates[dates.indexOf(day) + days];
      if (there) onDay(there);
    } else tell(hours[Math.max(0, Math.min(hours.length - 1, to!))]);
  };

  const words = dayWords(day, now);
  const elsewhere = shownAt > 0;
  // From a week on the weekday comes round again, so it has its date with it.
  const again = shownAt >= 7;
  return (
    <div
      className={`day-scrub week-scrub${elsewhere ? " is-elsewhere" : ""}${again ? " is-again" : ""}`}
      data-week-scrub
    >
      <p className="sr-only" aria-live="polite" data-finder-day={day}>
        {words.name}
        {dates.indexOf(day) >= NEAR_DAYS && ` ${words.date}, less certain`}
      </p>
      <DaySteps dates={dates} day={day} now={now} onDay={onDay}>
        <div
          ref={scroller}
          className="wk-window"
          onPointerDown={panStart}
          onPointerMove={panMove}
          onClick={press}
          data-week-window
        >
          <div
            className="wk-days"
            style={{ "--wk-days": dates.length } as CSSProperties}
          >
            <div ref={span} className="wk-span">
              {week.days.map((d, i) => (
                <span
                  key={d.date}
                  className={`wk-day${i === shownAt ? " is-on" : ""}`}
                  style={{
                    left: `${share(d.from) * 100}%`,
                    width: `${(share(d.to) - share(d.from)) * 100}%`,
                  }}
                  aria-hidden="true"
                  data-week-day={d.date}
                >
                  {i === 0
                    ? "Today"
                    : `${dayShort(d.from)} ${Number(d.date.slice(-2))}`}
                </span>
              ))}
              <i className="ds-track" aria-hidden="true" />
              {now >= week.from && now <= week.to && (
                <>
                  <i
                    className="ds-gone"
                    style={place(now)}
                    aria-hidden="true"
                  />
                  <i
                    className="ds-now"
                    style={place(now)}
                    aria-hidden="true"
                    data-now
                  />
                </>
              )}
              <Slider
                bare
                className="wk-input"
                aria-label="Hour"
                min={first}
                max={last}
                step={60000}
                value={Math.max(first, Math.min(last, at))}
                aria-valuetext={valueText(shown)}
                onChange={(to) => tell(hours[nearestIndex(hours, to)])}
                onKeyDown={keys}
                data-hour-track
              />
              <b
                className={`ds-thumb${held === null ? "" : " is-held"}`}
                style={place(at)}
                aria-hidden="true"
                onPointerDown={grab}
                onPointerMove={(event) => {
                  drag.current.x = event.clientX;
                }}
                onPointerUp={drop}
                onPointerCancel={drop}
                data-hour-when
              >
                {elsewhere && `${dayShort(shown)} `}
                {again && `${Number(week.days[shownAt].date.slice(-2))}, `}
                {clock(shown)}
              </b>
            </div>
          </div>
        </div>
      </DaySteps>
    </div>
  );
}

export default memo(WeekScrub);
