import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  pillContent,
  pillHtml,
  type PillReading,
} from "../force5/src/pillContent";
import type { TideEvent } from "../force5/src/tides";
import { waveStars } from "../force5/src/waveStars";
import { speedShort, type Units, type WaveUnits } from "../force5/src/units";
import type { Spot } from "../force5/src/weather";
import { Link } from "../ui/Link";
import { StarGlyphs } from "../ui/StarGlyphs";
import { TidalDepthGlyph } from "./chartGlyphs";
import type { PlaceHour } from "./ratings";
import { clock } from "./strip";
import * as mapCopy from "../copy/map";
import { say } from "../copy/fill";

/** A box on the screen, in CSS pixels from its top left corner. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where a peek may stand: the screen between the controls along its top and
 * the dock at its foot, and the boxes inside that which it must keep clear
 * of, such as the round buttons over the dock.
 */
export interface PeekRoom extends Box {
  avoid: readonly Box[];
}

/** The gap between the pill and its peek. */
const GAP = 6;

/**
 * Where a peek `w` by `h` stands beside its pill: to the pill's right where
 * it fits, else to its left, else below it, else above it, each wholly in
 * the room and clear of what the room asks it to avoid. Beside the pill it
 * is level with the pill's middle as far as the room lets it be, and above
 * or below it is centred on the pill the same way. Where none of them fits,
 * it stands to the right as near as the room allows. The origin is the
 * point on the peek's edge nearest the pill, which it grows out of. Null
 * while the pill is out of the room, as through a pan that takes it away.
 */
export function placePeek(
  pill: Box,
  w: number,
  h: number,
  room: PeekRoom,
): { left: number; top: number; origin: string } | null {
  const cx = (pill.left + pill.right) / 2;
  const cy = (pill.top + pill.bottom) / 2;
  if (cx < room.left || cx > room.right || cy < room.top || cy > room.bottom)
    return null;
  const inX = (x: number) => Math.max(room.left, Math.min(x, room.right - w));
  const inY = (y: number) => Math.max(room.top, Math.min(y, room.bottom - h));
  const level = inY(cy - h / 2);
  const centred = inX(cx - w / 2);
  const sides = [
    { left: pill.right + GAP, top: level },
    { left: pill.left - GAP - w, top: level },
    { left: centred, top: pill.bottom + GAP },
    { left: centred, top: pill.top - GAP - h },
  ];
  const fits = ({ left, top }: { left: number; top: number }) =>
    left >= room.left &&
    left + w <= room.right &&
    top >= room.top &&
    top + h <= room.bottom &&
    room.avoid.every(
      (a) =>
        left >= a.right ||
        left + w <= a.left ||
        top >= a.bottom ||
        top + h <= a.top,
    );
  const at = sides.findIndex(fits);
  const { left, top } =
    at < 0 ? { left: inX(sides[0].left), top: level } : sides[at];
  const y = Math.max(0, Math.min(h, cy - top));
  const x = Math.max(0, Math.min(w, cx - left));
  const origin = [`0 ${y}px`, `100% ${y}px`, `${x}px 0`, `${x}px 100%`][
    Math.max(0, at)
  ];
  return { left, top, origin };
}

/** The wind's line: the arrow, the wind with its unit, and the gust after it. */
function windParts(reading: PillReading, units: Units) {
  const parts = pillContent(
    "none",
    { ...reading, sky: null, rain: null },
    units,
  );
  return parts && reading.gustKn !== null && reading.windKn !== null
    ? {
        ...parts,
        sup: say(mapCopy.gustGustKn, {
          gustKn: speedShort(reading.gustKn, units),
        }),
      }
    : parts;
}

/** The waves' line: the arrow and the wave's face ("3–4 ft face"). */
function waveParts(reading: PillReading, units: Units, waveUnits: WaveUnits) {
  const parts = pillContent("waves", reading, units, waveUnits);
  return parts && parts.unit
    ? { ...parts, unit: say(mapCopy.unitFace, { unit: parts.unit }), sup: null }
    : parts;
}

/** The weather: the sky's glyph and the air's temperature, as the pill has them. */
function weatherParts(reading: PillReading, units: Units) {
  const parts = pillContent("weather", reading, units);
  return parts && { ...parts, sup: null };
}

/** One line's figures, drawn as the pills draw them (force5/src/pillContent.ts). */
function Figures({ html, line }: { html: string; line?: string }) {
  return (
    <span
      className="sp-fig"
      data-peek-line={line}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * One spot at the hour the map shows, where no list stands beside the map,
 * opened by a tap on its pill and standing beside that pill. Its name is the
 * link to its page, as is a second tap on the pill. Under the name: the wind
 * and its gust, the wave's face, then the sky with the air and the tide's
 * next turn on one line. The figures are the pills' own, so the peek and the
 * pills read alike. (The full chart shows a chosen spot's forecast in its
 * scrub bar, src/ScrubBar.tsx.)
 *
 * No line has a name: each says what it is by its arrow, its unit or its
 * glyph, and a line with nothing to show is left out. The wind's stars end
 * the wind's line and the wave stars the waves', only where the hour earns
 * some, or would but for the gusts or the shore; an hour with none shows
 * none. The hour itself is not said: the strip of hours says it.
 *
 * It grows out of the pill's side, keeps beside the pill as the map moves,
 * and stands aside while the pill is out of the room. A tap away from the
 * spots closes it (src/App.tsx `tapChart`), as does Escape.
 */
export default function SpotPeek({
  spot,
  hour,
  reading,
  tides,
  time,
  units,
  waveUnits,
  href,
  room,
  onClose,
}: {
  spot: Spot;
  hour: PlaceHour | undefined;
  reading: PillReading;
  tides: readonly TideEvent[];
  /** The hour shown. */
  time: number | null;
  units: Units;
  waveUnits: WaveUnits;
  /** The spot's own page. */
  href: string;
  /** Where on the screen the peek may stand, as it is now. */
  room: () => PeekRoom;
  onClose: () => void;
}) {
  const stars = hour?.rating && hour.daylight ? hour.rating : null;
  // The wave stars, by day, where the sea is read (force5/src/waveStars.ts).
  const sea = reading.sea;
  const waves =
    sea && !reading.inland && !reading.dark
      ? waveStars({
          height: sea.height,
          period: sea.period,
          direction: sea.direction,
          windFrom: reading.from,
          windKn: reading.windKn,
          facing: reading.facing ?? null,
        })
      : null;
  const turn =
    time === null ? null : tides.find((t) => Date.parse(t.time) > time);
  const weather =
    reading.air !== null || reading.sky !== null
      ? pillHtml(weatherParts(reading, units))
      : "";

  // Its place beside the pill, measured before it is painted and again
  // whenever the pill moves or changes (its light is moved by a style of
  // its own) or the peek itself changes size.
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ room, onClose });
  latest.current = { room, onClose };
  const [at, setAt] = useState<ReturnType<typeof placePeek>>(null);
  useLayoutEffect(() => {
    const light = document.querySelector<HTMLElement>(
      `.spot-marker[data-spot-id="${CSS.escape(spot.id)}"]`,
    );
    const el = box.current;
    if (!light || !el) return;
    const place = () => {
      const pill = light.querySelector(".lt-pill")?.getBoundingClientRect();
      const r = pill?.width ? pill : light.getBoundingClientRect();
      setAt(
        placePeek(r, el.offsetWidth, el.offsetHeight, latest.current.room()),
      );
    };
    place();
    const moved = new MutationObserver(place);
    moved.observe(light, {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
    });
    const sized = new ResizeObserver(place);
    sized.observe(el);
    window.addEventListener("resize", place);
    return () => {
      moved.disconnect();
      sized.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [spot.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") latest.current.onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div
      ref={box}
      className="spot-peek"
      role="group"
      aria-label={spot.name}
      data-spot-peek={spot.id}
      style={
        at
          ? { left: at.left, top: at.top, transformOrigin: at.origin }
          : { visibility: "hidden" }
      }
    >
      <Link href={href} className="sp-name" data-peek-open>
        {spot.name}
      </Link>
      {reading.windKn !== null && (
        <div className="sp-line" data-peek-line="wind">
          <Figures html={pillHtml(windParts(reading, units))} />
          {stars && (stars.stars > 0 || stars.potential > stars.stars) && (
            <StarGlyphs
              stars={stars.stars}
              potential={stars.potential}
              size={10}
              className="sp-stars"
            />
          )}
        </div>
      )}
      {sea && !reading.inland && (
        <div className="sp-line" data-peek-line="waves">
          <Figures html={pillHtml(waveParts(reading, units, waveUnits))} />
          {waves && (waves.stars > 0 || waves.potential > waves.stars) && (
            <StarGlyphs
              stars={waves.stars}
              potential={waves.potential}
              size={10}
              waves
              className="sp-stars"
            />
          )}
        </div>
      )}
      {(weather || turn) && (
        <div className="sp-line">
          {weather && <Figures html={weather} line="weather" />}
          {turn && (
            <span className="sp-fig" data-peek-line="tide">
              <TidalDepthGlyph size={14} strokeWidth={1.75} />
              {turn.kind === "high" ? mapCopy.high : mapCopy.low}{" "}
              {clock(Date.parse(turn.time))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
