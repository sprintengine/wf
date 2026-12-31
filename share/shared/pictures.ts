/**
 * The picture a shared link carries into a chat: 1200 by 630, in the site's
 * dark theme whatever the reader's, since the link belongs to nobody's
 * settings. A chat shows it about 300 pixels wide, so nothing in it is set
 * under 28.
 */
import { windColor } from "../../force5/src/windPalette.js";
import { Canvas, drawable, textWidth, type FaceName } from "./canvas.js";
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
    points: readonly (readonly [number, number])[];
  }[];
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

export function drawDay(day: DayPicture): Canvas {
  const c = new Canvas(PICTURE.width, PICTURE.height, INK.ground);
  head(c, day.name, day.day);

  const range = day.lo === day.hi ? `${day.hi}` : `${day.lo}–${day.hi}`;
  let x = c.text(range, EDGE - 4, 312, 116, "semibold", INK.ink) + 14;
  x = c.text("kn", x, 312, 44, "medium", INK["ink-muted"]) + 40;
  if (day.from) {
    // Pointing the way it blows, as every arrow on the site does.
    const turn = ((day.from.degrees + 180) * Math.PI) / 180;
    const arrow = [
      [0, -30],
      [20, 24],
      [0, 12],
      [-20, 24],
    ].map(
      ([px, py]) =>
        [
          x + 28 + px * Math.cos(turn) - py * Math.sin(turn),
          274 + px * Math.sin(turn) + py * Math.cos(turn),
        ] as const,
    );
    c.fill([arrow], INK.ink);
    x = c.text(day.from.name, x + 72, 290, 44, "semibold", INK.ink) + 28;
  }
  if (day.gust !== null)
    c.text(`gusts ${day.gust}`, x, 290, 36, "medium", INK["ink-muted"]);
  if (day.stars !== null) stars(c, day.stars, RIGHT, 276, 23, 52);

  // The wind through the light, a bar an hour in its own colour, the gust over
  // it: the same scale every day, so that two days shared can be compared.
  const [top, foot] = [364, 540];
  const n = day.hours.length;
  const gap = n > 18 ? 6 : 10;
  const wide = (RIGHT - EDGE + gap) / Math.max(n, 1) - gap;
  const most = Math.max(
    30,
    ...day.hours.map((hour) => Math.max(hour.kn, hour.gust ?? 0)),
  );
  const tall = (kn: number) => Math.max(6, ((foot - top) * kn) / most);
  day.hours.forEach((hour, i) => {
    const left = EDGE + i * (wide + gap);
    const colour = windColor(hour.kn);
    if (hour.gust !== null && hour.gust > hour.kn) {
      const h = tall(hour.gust);
      c.box(left, foot - h, wide, h, [8, 8, 0, 0], colour, 0.3);
    }
    const h = tall(hour.kn);
    c.box(left, foot - h, wide, h, [8, 8, 0, 0], colour);
    if (n <= 11 || hour.hour % 3 === 0)
      c.text(
        String(hour.hour).padStart(2, "0"),
        left + wide / 2,
        582,
        30,
        "medium",
        INK["ink-muted"],
        "middle",
      );
  });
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

/** A line's colour at each speed, as the chart draws it, slowest first. */
const BANDS = [INK["ink-disabled"], INK.ink, INK["chart-magenta"]];

/** The track, north up and as wide as it is high, in a box; nothing of where it is. */
function track(
  c: Canvas,
  lines: SessionPicture["lines"],
  box: { x: number; y: number; w: number; h: number },
) {
  const all = lines.flatMap((line) => line.points);
  if (!all.length) return;
  const range = (k: 0 | 1) =>
    all.reduce(
      ([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])],
      [Infinity, -Infinity],
    );
  const [west, east] = range(0);
  const [south, north] = range(1);
  const across = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const [w, h] = [(east - west) * across || 1e-6, north - south || 1e-6];
  const scale = Math.min(box.w / w, box.h / h);
  const at = ([lon, lat]: readonly [number, number]) =>
    [
      box.x + (box.w - w * scale) / 2 + (lon - west) * across * scale,
      box.y + (box.h - h * scale) / 2 + (north - lat) * scale,
    ] as const;
  // The fastest last, over the rest.
  for (const line of [...lines].sort((a, b) => a.band - b.band))
    c.stroke(line.points.map(at), 6, BANDS[line.band] ?? INK.ink);
}

/** Where a session's picture has its track, from here to the right edge. */
export const TRACK_LEFT = 560;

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
  track(c, session.lines, { x: 616, y: 56, w: 528, h: 518 });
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
  c.text(session.day, EDGE, 176, 32, "medium", INK["ink-muted"]);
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
