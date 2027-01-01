/**
 * The picture a shared link carries into a chat: 1200 by 630, in the site's
 * dark theme whatever the reader's, since the link belongs to nobody's
 * settings. A chat shows it about 300 pixels wide, so nothing in it is set
 * under 28.
 */
import { windColor } from "../../force5/src/windPalette.js";
import {
  Canvas,
  drawable,
  outline,
  textWidth,
  type FaceName,
} from "./canvas.js";
import { badgeOf, type Shape } from "../../sessions/shared/badge.js";
import type { Award } from "../../sessions/shared/types.js";
import { countyName } from "../../site/shared/county.js";

export const PICTURE = { width: 1200, height: 630 } as const;

/** ui/theme.css, its dark block (held equal by pictures.test.ts). */
export const INK = {
  ground: "#0c0c0e",
  sunken: "#17171b",
  raised: "#26262c",
  ink: "#f2f2f4",
  "ink-2": "#c9c9cf",
  "ink-muted": "#8f8f99",
  "ink-disabled": "#6b6b74",
  "chart-magenta": "#ff5aae",
  "stars-1": "#6f2a4f",
  "stars-2": "#9d3672",
  "stars-3": "#cc4796",
  "stars-4": "#ee62b0",
  "stars-5": "#ff9ad3",
} as const;

const EDGE = 64;
const RIGHT = PICTURE.width - EDGE;

/** The chart's star, at a radius of 5 round its middle (ui/StarGlyphs.tsx). */
const STAR =
  "M0 -5L1.47 -2.02L4.76 -1.55L2.38 0.77L2.94 4.05L0 2.5L-2.94 4.05L-2.38 0.77L-4.76 -1.55L-1.47 -2.02";

/** One hour of the day in the picture. */
export interface PictureHour {
  /** Its hour on an Irish clock. */
  hour: number;
  kn: number;
  gust: number | null;
}
export interface DayPicture {
  name: string;
  /** "Thursday 31 December". */
  day: string;
  /** Its light, hour by hour. */
  hours: readonly PictureHour[];
  lo: number;
  hi: number;
  /** The most gust in it. */
  gust: number | null;
  /** Where the wind is from: degrees, and "SW". */
  from: { degrees: number; name: string } | null;
  /** The most stars of any hour; null where the hours are not rated. */
  stars: number | null;
}
export interface WeekPicture {
  name: string;
  county: string | null;
  days: readonly {
    /** "Thu". */
    label: string;
    day: number;
    lo: number;
    hi: number;
    stars: number | null;
    /** Its wind, morning to evening, in knots. */
    parts: readonly (number | null)[];
  }[];
}
/** West, south, east, north. */
export type Bounds = readonly [number, number, number, number];
type Place = readonly [number, number];
/** A piece of water: its outline, and as much of that as is a shore. */
export interface Water {
  sea: boolean;
  rings: readonly (readonly Place[])[];
  coast: readonly (readonly Place[])[];
}
export interface EventPicture extends WordsPicture {
  /** The wind on its day, the figures those of its own hours. */
  wind: Omit<DayPicture, "name" | "day"> & {
    /** Its first hour, and the hour it is over by. */
    during: readonly [number, number];
  };
}
export interface WordsPicture {
  /** Over the title: "Lesson or demo". */
  over: string;
  title: string;
  lines: readonly string[];
}
export interface SessionPicture {
  /** The riding place it was at, where one is near. */
  name: string;
  day: string;
  /** Each figure's name, value and unit (sessions/shared/words.ts). */
  figures: readonly (readonly [string, string, string])[];
  /** What was ridden, a colour a speed: longitude, then latitude. */
  lines: readonly {
    band: number;
    points: readonly Place[];
  }[];
  /** The water it was on, where there is no chart to lay over it. */
  water?: readonly Water[] | null;
}

/** The largest size from `size` down that `text` fits `width` at. */
function fitting(face: FaceName, text: string, size: number, width: number) {
  const wide = textWidth(face, size, text);
  return wide > width ? (size * width) / wide : size;
}

/** `text` on as few lines as hold it, at most `lines`; the last one cut at a word. */
export function wrapped(
  face: FaceName,
  size: number,
  text: string,
  width: number,
  lines: number,
): string[] {
  const out: string[] = [];
  let line = "";
  const fits = (words: string) => textWidth(face, size, words) <= width;
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (fits(next) || !line) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  out.push(line);
  if (out.length <= lines) return out;
  let last = out[lines - 1];
  while (last && !fits(`${last}…`)) last = last.replace(/ ?[^ ]+$/, "");
  return [...out.slice(0, lines - 1), `${last}…`];
}

function wordmark(c: Canvas, y: number) {
  const size = 40;
  const end = RIGHT - textWidth("domain", size, ".ie");
  c.text(".ie", end, y, size, "domain", INK["chart-magenta"]);
  c.text("wingfoil", end, y, size, "display", INK.ink, "right");
  return end - textWidth("display", size, "wingfoil");
}

function stars(
  c: Canvas,
  n: number,
  right: number,
  y: number,
  radius: number,
  gap: number,
) {
  const lit = INK[`stars-${Math.max(1, n)}` as "stars-1"];
  for (let i = 0; i < 5; i++)
    c.path(
      STAR,
      right - radius - (4 - i) * gap,
      y,
      radius / 5,
      i < n ? lit : INK.raised,
    );
}

/** A name, and what it is under it, left of the wordmark. */
function head(c: Canvas, name: string, under: string) {
  const mark = wordmark(c, 112);
  const shown = drawable(name);
  const size = fitting("display", shown, 84, mark - EDGE - 48);
  c.text(shown, EDGE - 2, 118, size, "display", INK.ink);
  c.text(under, EDGE, 178, 38, "medium", INK["ink-muted"]);
}

/** Pointing the way the wind blows, as every arrow on the site does. */
function arrow(c: Canvas, x: number, y: number, from: number, size = 1) {
  const turn = ((from + 180) * Math.PI) / 180;
  const [sin, cos] = [Math.sin(turn) * size, Math.cos(turn) * size];
  const points = [
    [0, -30],
    [20, 24],
    [0, 12],
    [-20, 24],
  ].map(
    ([px, py]) => [x + px * cos - py * sin, y + px * sin + py * cos] as const,
  );
  c.fill([points], INK.ink);
}

/**
 * The wind through the light, a bar an hour in its own colour, the gust over
 * it: the same scale every day, so that two days shared can be compared. The
 * hours not in `during` are dim.
 */
function bars(
  c: Canvas,
  hours: readonly PictureHour[],
  box: { left: number; top: number; foot: number; words: number },
  during?: readonly [number, number],
) {
  const n = hours.length;
  const gap = n > 18 || during ? 6 : 10;
  const wide = (RIGHT - box.left + gap) / Math.max(n, 1) - gap;
  const most = Math.max(
    30,
    ...hours.map((hour) => Math.max(hour.kn, hour.gust ?? 0)),
  );
  const tall = (kn: number) => Math.max(6, ((box.foot - box.top) * kn) / most);
  hours.forEach((hour, i) => {
    const left = box.left + i * (wide + gap);
    const colour = windColor(hour.kn);
    const on = !during || (hour.hour >= during[0] && hour.hour < during[1]);
    const bar = (kn: number, alpha: number) =>
      c.box(
        left,
        box.foot - tall(kn),
        wide,
        tall(kn),
        [8, 8, 0, 0],
        colour,
        alpha,
      );
    if (on && hour.gust !== null && hour.gust > hour.kn) bar(hour.gust, 0.3);
    bar(hour.kn, on ? 1 : 0.3);
    if ((n <= 11 && !during) || hour.hour % 3 === 0)
      c.text(
        String(hour.hour).padStart(2, "0"),
        left + wide / 2,
        box.words,
        30,
        "medium",
        INK["ink-muted"],
        "middle",
      );
  });
}

export function drawDay(day: DayPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  head(c, day.name, day.day);

  const range = day.lo === day.hi ? `${day.hi}` : `${day.lo}–${day.hi}`;
  let x = c.text(range, EDGE - 4, 312, 116, "semibold", INK.ink) + 14;
  x = c.text("kn", x, 312, 44, "medium", INK["ink-muted"]) + 40;
  if (day.from) {
    arrow(c, x + 28, 274, day.from.degrees);
    x = c.text(day.from.name, x + 72, 290, 44, "semibold", INK.ink) + 28;
  }
  if (day.gust !== null)
    c.text(`gusts ${day.gust}`, x, 290, 36, "medium", INK["ink-muted"]);
  if (day.stars !== null) stars(c, day.stars, RIGHT, 276, 23, 52);

  bars(c, day.hours, { left: EDGE, top: 364, foot: 540, words: 582 });
  return c;
}

export function drawWeek(week: WeekPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  head(c, week.name, week.county ? drawable(countyName(week.county)) : "");
  const n = week.days.length;
  const gap = 14;
  const wide = (RIGHT - EDGE + gap) / Math.max(n, 1) - gap;
  const [top, foot] = [236, 566];
  const most = Math.max(
    30,
    ...week.days.flatMap((d) => d.parts.map((kn) => kn ?? 0)),
  );
  week.days.forEach((day, i) => {
    const left = EDGE + i * (wide + gap);
    const middle = left + wide / 2;
    c.box(left, top, wide, foot - top, 18, INK.sunken);
    const name = `${day.label} ${day.day}`;
    c.text(
      name,
      middle,
      top + 48,
      fitting("semibold", name, 32, wide - 24),
      "semibold",
      INK.ink,
      "middle",
    );
    if (day.stars !== null)
      stars(c, day.stars, middle + 2 * 24 + 11, top + 82, 11, 24);
    const range = day.lo === day.hi ? `${day.hi}` : `${day.lo}–${day.hi}`;
    c.text(
      range,
      middle,
      top + 146,
      fitting("semibold", range, 36, wide - 24),
      "semibold",
      INK["ink-2"],
      "middle",
    );
    const bar = (wide - 40 + 6) / day.parts.length - 6;
    day.parts.forEach((kn, k) => {
      if (kn === null) return;
      const h = Math.max(5, (150 * kn) / most);
      c.box(
        left + 20 + k * (bar + 6),
        foot - h,
        bar,
        h,
        [5, 5, 0, 0],
        windColor(kn),
      );
    });
  });
  return c;
}

export function drawWords({ over, title, lines }: WordsPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  c.text(drawable(over), EDGE, 112, 38, "medium", INK["ink-muted"]);
  wordmark(c, 112);
  const shown = wrapped("semibold", 84, drawable(title), RIGHT - EDGE, 2);
  shown.forEach((line, i) =>
    c.text(
      line,
      EDGE - 4,
      248 + i * 98,
      fitting("semibold", line, 84, RIGHT - EDGE),
      "semibold",
      INK.ink,
    ),
  );
  const said = lines.map(drawable).filter(Boolean);
  said.forEach((line, i) =>
    c.text(
      line,
      EDGE,
      566 - (said.length - 1 - i) * 58,
      fitting("medium", line, 42, RIGHT - EDGE),
      "medium",
      i ? INK["ink-muted"] : INK["ink-2"],
    ),
  );
  return c;
}

export interface AwardPicture extends Pick<Award, "board" | "period"> {
  /** What it was won for: "Fastest rider". */
  title: string;
  /** When, and who by. */
  when: string;
  name: string;
  /** The figure it was won with, and its unit. */
  figure: readonly [string, string];
}

/** An award: its badge, and beside it what for, when, who by and with what. */
export function drawAward(award: AwardPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  const badge = badgeOf(award);
  const scale = Math.min(440 / badge.width, 520 / badge.height);
  const [left, top] = [
    EDGE + (440 - badge.width * scale) / 2,
    (PICTURE.height - badge.height * scale) / 2,
  ];
  const put = (shapes: readonly Shape[]) => {
    for (const { path, colour, width, alpha } of shapes)
      if (width)
        for (const line of outline(path, left, top, scale))
          c.stroke(line, width * scale, colour);
      else c.path(path, left, top, scale, colour, alpha);
  };
  put(badge.under);
  const { x, y, r } = badge.circle;
  c.within(left + x * scale, top + y * scale, r * scale, () =>
    put(badge.scene),
  );
  // Over the hard edge the scene was cut at.
  const edge = [
    Array.from({ length: 121 }, (_, i): [number, number] => {
      const turn = (i * Math.PI) / 60;
      const out = (r + 0.9) * scale;
      return [
        left + x * scale + out * Math.cos(turn),
        top + y * scale + out * Math.sin(turn),
      ];
    }),
  ];
  c.stroke(edge[0], 2 * scale, INK.ground);
  put(badge.over);
  const { mark } = badge;
  c.text(
    mark.text,
    left + mark.x * scale,
    top + mark.y * scale,
    mark.size * scale,
    "semibold",
    mark.colour,
    "middle",
  );

  const from = 568;
  const wide = RIGHT - from;
  wordmark(c, 112);
  const title = wrapped("semibold", 64, award.title, wide, 2);
  title.forEach((line, i) =>
    c.text(line, from - 3, 236 + i * 74, 64, "semibold", INK.ink),
  );
  const below = 236 + (title.length - 1) * 74;
  c.text(award.when, from, below + 58, 36, "medium", INK["ink-muted"]);
  const name = drawable(award.name);
  c.text(
    name,
    from,
    below + 158,
    fitting("semibold", name, 44, wide),
    "semibold",
    INK.ink,
  );
  const [value, unit] = award.figure;
  const end = c.text(value, from - 2, below + 232, 60, "semibold", INK.ink);
  c.text(unit, end + 8, below + 232, 30, "medium", INK["ink-muted"]);
  return c;
}

/**
 * An event with the wind on its day: what and when, then the wind in its
 * hours, and those hours lit among the rest of the day's.
 */
export function drawEvent({ over, title, lines, wind }: EventPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  c.text(drawable(over), EDGE, 98, 36, "medium", INK["ink-muted"]);
  wordmark(c, 98);
  const shown = drawable(title);
  const one = fitting("semibold", shown, 84, RIGHT - EDGE);
  // One long line gets small: then it is two.
  const [size, rows] =
    one >= 64
      ? [one, [shown]]
      : [62, wrapped("semibold", 62, shown, RIGHT - EDGE, 2)];
  rows.forEach((line, i) =>
    c.text(
      line,
      EDGE - 3,
      (rows.length === 1 ? 212 : 178) + i * 68,
      fitting("semibold", line, size, RIGHT - EDGE),
      "semibold",
      INK.ink,
    ),
  );
  lines.forEach((text, i) => {
    const line = drawable(text);
    c.text(
      line,
      EDGE,
      304 + i * 52,
      fitting("medium", line, 40, RIGHT - EDGE),
      "medium",
      i ? INK["ink-muted"] : INK["ink-2"],
    );
  });

  const middle = 540;
  const range = wind.lo === wind.hi ? `${wind.hi}` : `${wind.lo}–${wind.hi}`;
  let x = c.text(range, EDGE - 3, 494, 88, "semibold", INK.ink) + 10;
  x = c.text("kn", x, 494, 36, "medium", INK["ink-muted"]) + 24;
  if (wind.from) {
    arrow(c, x + 22, 466, wind.from.degrees, 0.8);
    c.text(wind.from.name, x + 54, 480, 38, "semibold", INK.ink);
  }
  // None says little of a beach clean.
  if (wind.stars) stars(c, wind.stars, EDGE + 4 * 46 + 40, 556, 20, 46);
  bars(
    c,
    wind.hours,
    { left: middle, top: 404, foot: 542, words: 584 },
    wind.during,
  );
  return c;
}

/** A line's colour at each speed, as the chart draws it, slowest first. */
const BANDS = [INK["ink-disabled"], INK.ink, INK["chart-magenta"]];

/** Where a session's picture has its track, from here to the right edge. */
export const TRACK_LEFT = 560;

/** The panel's track: its box, with room round it for the shore, and the least it shows, in degrees north. */
const ROUND = { x: 680, y: 115, w: 400, h: 400 };
const LEAST = 0.004;

/** How the panel shows a track, north up and as wide as it is high; null with no track. */
function viewOf(lines: SessionPicture["lines"]) {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { points } of lines)
    for (const [lon, lat] of points) {
      west = Math.min(west, lon);
      east = Math.max(east, lon);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
    }
  if (west > east) return null;
  const [lon, lat] = [(west + east) / 2, (south + north) / 2];
  const narrow = Math.cos((lat * Math.PI) / 180);
  const scale = Math.min(
    ROUND.w / Math.max((east - west) * narrow, LEAST),
    ROUND.h / Math.max(north - south, LEAST),
  );
  const [x, y] = [ROUND.x + ROUND.w / 2, ROUND.y + ROUND.h / 2];
  return {
    at: (p: Place) =>
      [x + (p[0] - lon) * narrow * scale, y - (p[1] - lat) * scale] as const,
    bounds: [
      lon - (x - TRACK_LEFT) / narrow / scale,
      lat - (PICTURE.height - y) / scale,
      lon + (PICTURE.width - x) / narrow / scale,
      lat + y / scale,
    ] satisfies Bounds,
  };
}

/** The part of the chart that the panel shows of a track, or null with none. */
export const panelBounds = (lines: SessionPicture["lines"]) =>
  viewOf(lines)?.bounds ?? null;

/** A line without the points too near the one before to be seen. */
function thinned(line: readonly Place[]): Place[] {
  const kept: Place[] = [];
  line.forEach((p, i) => {
    const last = kept.at(-1);
    if (
      !last ||
      i === line.length - 1 ||
      Math.hypot(p[0] - last[0], p[1] - last[1]) >= 5
    )
      kept.push(p);
  });
  return kept;
}

/** The chart's own water, land and coast. */
const CHART = { sea: "#1e4858", lake: "#225367", land: "#1b1b1f" } as const;
const CREDIT = "© OpenStreetMap, OpenMapTiles";

/** The track, and the water under it where that is known. */
function track(c: Canvas, { lines, water }: SessionPicture) {
  const view = viewOf(lines);
  if (!view) return;
  if (water) {
    c.box(
      TRACK_LEFT,
      0,
      PICTURE.width - TRACK_LEFT,
      PICTURE.height,
      0,
      CHART.land,
    );
    for (const { sea, rings } of water)
      c.fill(
        rings.map((ring) => ring.map(view.at)),
        sea ? CHART.sea : CHART.lake,
      );
    for (const { sea, coast } of water)
      if (sea)
        for (const line of coast)
          c.stroke(thinned(line.map(view.at)), 2, INK["ink-2"]);
  }
  // The fastest last, over the rest.
  const drawn = [...lines]
    .sort((a, b) => a.band - b.band)
    .map((line) => ({
      points: thinned(line.points.map(view.at)),
      colour: BANDS[line.band] ?? INK.ink,
    }));
  if (water) for (const { points } of drawn) c.stroke(points, 11, INK.ground);
  for (const { points, colour } of drawn) c.stroke(points, 6, colour);
  if (water)
    c.text(
      CREDIT,
      PICTURE.width - 16,
      614,
      16,
      "medium",
      INK["ink-2"],
      "right",
    );
}

/** The track is on a plain panel, for a chart to be laid over where there is one. */
export function drawSession(session: SessionPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  c.box(
    TRACK_LEFT,
    0,
    PICTURE.width - TRACK_LEFT,
    PICTURE.height,
    0,
    INK.sunken,
  );
  track(c, session);
  // What the water ran over on its way to the edge.
  c.box(0, 0, TRACK_LEFT, PICTURE.height, 0, INK.ground);
  const wide = 560 - 2 * EDGE + 24;
  const name = drawable(session.name);
  c.text(
    name,
    EDGE - 2,
    124,
    fitting("display", name, 64, wide),
    "display",
    INK.ink,
  );
  const when = drawable(session.day);
  c.text(
    when,
    EDGE,
    176,
    fitting("medium", when, 32, wide),
    "medium",
    INK["ink-muted"],
  );
  session.figures.forEach(([called, value, unit], i) => {
    // One under another, or two by two where there are more than three.
    const few = session.figures.length <= 3;
    const left = few ? EDGE : EDGE + (i % 2) * 232;
    const y = 244 + (few ? i : i >> 1) * 114;
    const size = few ? 60 : 46;
    c.text(called, left, y, 28, "medium", INK["ink-muted"]);
    const x = c.text(value, left - 2, y + size, size, "semibold", INK.ink) + 8;
    c.text(unit, x, y + size, size / 2, "medium", INK["ink-muted"]);
  });
  const end = c.text("wingfoil", EDGE, 590, 32, "display", INK.ink);
  c.text(".ie", end, 590, 32, "domain", INK["chart-magenta"]);
  return c;
}
