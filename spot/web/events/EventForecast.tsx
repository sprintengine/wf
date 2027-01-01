/**
 * The forecast for an event, on its page: the wind in its own hours, those
 * hours lit among the rest of the day's as in the picture of a shared link
 * (share/shared/pictures.ts `drawEvent`), and what else a rider asks of them.
 */
import type { ReactNode } from "react";
import type { MapEvent } from "../../../events/shared/types";
import { eventDay } from "../../../events/shared/words";
import type { Prefs } from "../../../force5/src/prefs";
import { spotDayHref } from "../../../force5/src/siteNav";
import { windCss } from "../../../force5/src/windPalette";
import { ReadingGlyph } from "../../../shared/web/readingGlyphs";
import { Card, Heading, Link, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SkyGlyph } from "../glyphs";
import { Stars } from "../report/said";
import {
  HOUR,
  REPORT_DAYS,
  clock,
  compass,
  dublinDate,
  dublinMidnight,
  gustShown,
  windSay,
  windWords,
} from "../spot";
import { unitLabel, waveText } from "../../../force5/src/units";
import type { EventWind } from "./eventWind";

const styles = tv({
  slots: {
    // The graph takes what the picture beside it leaves.
    base: "flex h-full flex-col gap-4",
    now: "flex flex-wrap items-center gap-x-4 gap-y-2",
    speed: "flex items-baseline gap-1",
    figure: "text-title tabular-nums",
    unit: "text-body text-ink-muted",
    from: "inline-flex items-center gap-1.5 text-prose font-medium",
    arrow: "size-4 shrink-0 fill-none stroke-ink-2",
    stars: "ml-auto",
    notice: "ml-auto text-body font-medium text-warn",
    graph: "flex flex-1 gap-1",
    hour: "flex min-w-0 flex-1 flex-col gap-1.5",
    column: "relative min-h-24 flex-1 wide:min-h-40",
    bar: "absolute inset-x-0 bottom-0 rounded-t-sm",
    clock:
      "flex h-4 justify-center text-label whitespace-nowrap text-ink-muted tabular-nums",
    facts: "m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0",
    fact: "inline-flex items-center gap-1.5 text-body text-ink-2",
    // In the middle of what the graph would fill.
    quiet: "m-auto text-center text-body text-ink-muted",
  },
  variants: { on: { false: { bar: "opacity-30" } } },
});

/** The day's hours as bars in the wind's colours, its gusts behind the event's own. */
function Bars({ hours, said }: { hours: EventWind["hours"]; said: string }) {
  const s = styles();
  const most = Math.max(20, ...hours.map((h) => Math.max(h.kn, h.gust ?? 0)));
  const tall = (kn: number) => `${Math.max(4, (kn / most) * 100)}%`;
  return (
    <div className={s.graph()} role="img" aria-label={said} data-event-graph>
      {hours.map(({ hour, kn, gust, on }) => {
        const background = windCss(kn);
        return (
          <div key={hour} className={s.hour()}>
            <div className={s.column()}>
              {on && gust !== null && gust > kn && (
                <span
                  className={s.bar({ on: false })}
                  style={{ height: tall(gust), background }}
                />
              )}
              <span
                className={s.bar({ on })}
                style={{ height: tall(kn), background }}
                data-on={on || undefined}
              />
            </div>
            <span className={s.clock()}>
              {hour % 3 === 0 && String(hour).padStart(2, "0")}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function EventForecast({
  event,
  now,
  state,
  prefs: { units, waveUnits },
  className,
}: {
  event: MapEvent;
  now: number;
  /** Its wind, or why there is none to show. */
  state: EventWind | "loading" | "later" | "none" | "failed";
  prefs: Prefs;
  className?: string;
}) {
  const s = styles();
  const frame = (children: ReactNode) => (
    <Card className={className} data-event-forecast>
      <section className={s.base()} aria-labelledby="event-forecast">
        <Heading
          level="card"
          as="h2"
          id="event-forecast"
          aside={
            typeof state === "object" && (
              <Link href={spotDayHref(event.spotId, event.day)}>
                See the full day
              </Link>
            )
          }
        >
          Forecast
        </Heading>
        {children}
      </section>
    </Card>
  );
  if (state === "loading")
    return frame(
      <div className="h-48" aria-busy="true" aria-label="Loading">
        <Skeleton className="w-40 max-w-full" />
      </div>,
    );
  if (typeof state === "string") {
    // The day its forecast starts to reach it.
    const from = dublinDate(
      dublinMidnight(event.day) - (REPORT_DAYS - 1) * 24 * HOUR + 12 * HOUR,
    );
    return frame(
      <p className={s.quiet()}>
        {state === "later"
          ? `The forecast for this day starts on ${eventDay(from, dublinDate(now))}.`
          : state === "none"
            ? "There’s no forecast for these hours yet."
            : "We couldn’t load the forecast."}
      </p>,
    );
  }

  const { lo, hi, from, stars, notice, waves, tide, weather } = state;
  const [low, high] = [windSay(lo, units), windSay(hi, units)];
  const range = low === high ? high : `${low}–${high}`;
  const unit = units === "bft" ? "" : unitLabel(units);
  const gust = gustShown(hi, state.gust, units);
  return frame(
    <>
      <div className={s.now()}>
        <span className={s.speed()}>
          <span className={s.figure()}>{range}</span>
          {unit && <span className={s.unit()}>{unit}</span>}
        </span>
        {from !== null && (
          <span className={s.from()}>
            <svg
              className={s.arrow()}
              viewBox="-7 -7 14 14"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path
                d="M0 5.5V-5.2M-3 -1.8L0 -5.6L3 -1.8"
                transform={`rotate(${Math.round(from + 180)})`}
              />
            </svg>
            {compass(from)}
          </span>
        )}
        {notice ? (
          <span className={s.notice()}>{notice.word}</span>
        ) : (
          // None says little of a beach clean.
          !!stars && (
            <span className={s.stars()}>
              <Stars n={stars} size={20} />
              <span className="sr-only">{stars} of 5 stars at best</span>
            </span>
          )
        )}
      </div>
      <Bars
        hours={state.hours}
        said={`The wind through the day: ${range} ${unit} from ${event.from} to ${event.to}`}
      />
      <ul className={s.facts()}>
        {gust !== null && (
          <li className={s.fact()}>
            <ReadingGlyph of="wind" />
            Gusts {windWords(gust, units)}
          </li>
        )}
        {waves !== null && (
          <li className={s.fact()}>
            <ReadingGlyph of="waves" />
            Waves {waveText(waves, waveUnits)}
          </li>
        )}
        {tide && (
          <li className={s.fact()}>
            <ReadingGlyph of="tide" />
            {tide.tide === "high" ? "High" : "Low"} tide {clock(tide.time)}
          </li>
        )}
        {weather && weather.air_c !== null && (
          <li className={s.fact()}>
            <SkyGlyph weather={weather} dark={!state.start.daylight} />
            {Math.round(weather.air_c)}°
          </li>
        )}
      </ul>
    </>,
  );
}
