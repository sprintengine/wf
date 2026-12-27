/**
 * What a pill on the finder's map says (./lights.ts), by the field the map
 * shows: the map's one field, none, Wind, Waves, Weather or Tide, so that the
 * pills read what the map is coloured by.
 *
 * - None, and Tide (the shallows' depth, which has no figure at a spot): an
 *   arrow the way the wind blows, the wind with its unit, and the sky
 *   ("↗ 13 kn" and a cloud).
 * - Wind: the arrow and the wind with its unit ("↗ 13kn").
 * - Waves: an arrow the way the sea runs, the wave's face on the beach
 *   (./waveFace.ts) with its unit, feet or metres ("↙ 3–4ft"): the face, not
 *   the sea's own height, as
 *   the pill has room for one figure and riders read faces. A spot the open
 *   sea's waves do not reach has no wave pill.
 * - Weather: the sky beside the air's temperature, and the rain in the hour
 *   raised beside it while it rains.
 *
 * Before all of it, the spot's stars as a figure in a disc and its name
 * (`pillHtml`). The disc is in the stars' own colour, pink to purple as the
 * chart's rings are, where the wind's stars are what the pill speaks for
 * (`tint`): with no field, Wind, Weather or Tide. A wave pill's is in its wave
 * stars' green instead (./waveStars.ts), pale to deep, one star to five. An
 * hour with no stars has a grey 0, and one after dark no disc. The pill itself
 * is dark with light words.
 * The arrow alone may be red, for a wind blowing off the shore. Pure: the field, the reading and the units in, the
 * parts out, for lights.ts to draw and for a test to read.
 */
import { skyGlyph, type GlyphDef } from "../../shared/web/glyphSet";
import type { MapField } from "./mapField";
import type { WeatherIcon } from "./presentWeather";
import { faceFigure, seaFace } from "./waveFace";
import { waveStars } from "./waveStars";
import { speedShort, unitLabel, type Units, type WaveUnits } from "./units";

/** The map's field: the colour laid over it, or none (./mapField.ts). */
export type PillField = MapField;

/** One spot's reading at the hour the pills stand at. */
export interface PillReading {
  /** Where the wind blows from, in degrees, or null with no reading. */
  from: number | null;
  /** The wind and the gust, in knots, or null. */
  windKn: number | null;
  gustKn: number | null;
  /** The hour is after dark: the moon for the sun. */
  dark: boolean;
  /** The sky's present-weather group, or null where it is not read. */
  sky: WeatherIcon | null;
  /** The air, °C, or null. */
  air: number | null;
  /** The rain in the hour, mm, or null. */
  rain: number | null;
  /** The sea: its height in metres, period in seconds, and where it comes from. */
  sea: {
    height: number;
    period: number | null;
    direction: number | null;
  } | null;
  /** The open sea's waves do not reach the spot (a lake, a lough, a harbour). */
  inland: boolean;
  /** The beach's seaward bearing (./shoreFacing.ts), for the wave stars. */
  facing?: number | null;
}

/** What a pill is filled by: the wind's stars, the wave stars, or nothing. */
export type PillTint = "stars" | `waves${0 | 1 | 2 | 3 | 4 | 5}` | null;

/** The parts of a pill, in the order they stand. */
export interface PillParts {
  /** The arrow's turn, in degrees from pointing up, or null for none. */
  arrow: number | null;
  /** The sky's glyph, and where it stands: before the figure or after it. */
  sky: { icon: WeatherIcon; dark: boolean; first: boolean } | null;
  /** The figure the pill is about. */
  figure: string;
  /** Its unit, small, or null. */
  unit: string | null;
  /** A second figure, raised and quieter: the rain. */
  sup: string | null;
  /**
   * The colour the pill's disc takes (src/map.css): its spot's stars' (`.lt-tint`,
   * with the light's stars), its wave stars' (`.lt-wave.ws1…5`), or none.
   */
  tint: PillTint;
}

/** The rain counted as raining, mm in the hour. */
export const RAINING_MM = 0.1;

/** An arrow pointing the way something goes, from where it comes from. */
const going = (from: number | null) =>
  from === null ? null : Math.round(from + 180) % 360;

/** The sky's glyph: cloud and rain where no group is read but rain is. */
function skyOf(r: PillReading, first: boolean): PillParts["sky"] {
  const raining = (r.rain ?? 0) >= RAINING_MM;
  const icon =
    r.sky && raining && (r.sky === "clear" || r.sky === "partly")
      ? "rain"
      : (r.sky ?? (raining ? "rain" : null));
  return icon ? { icon, dark: r.dark, first } : null;
}

/**
 * A pill's parts for the field, or null for no pill at all: a spot the sea's
 * waves do not reach, with Waves on. A figure not read yet is a dash.
 */
export function pillContent(
  field: PillField,
  r: PillReading,
  units: Units,
  waveUnits: WaveUnits = "ft",
): PillParts | null {
  const wind = r.windKn === null ? "–" : speedShort(r.windKn, units);
  if (field === "waves") {
    if (r.inland) return null;
    const rated =
      r.sea && !r.dark
        ? waveStars({
            height: r.sea.height,
            period: r.sea.period,
            direction: r.sea.direction,
            windFrom: r.from,
            windKn: r.windKn,
            facing: r.facing ?? null,
          })
        : null;
    return {
      arrow: r.sea ? going(r.sea.direction) : null,
      sky: null,
      figure: r.sea
        ? faceFigure(seaFace(r.sea, r.facing ?? null), waveUnits)
        : "–",
      unit: r.sea ? waveUnits : null,
      sup: null,
      tint: rated
        ? (`waves${rated.stars}` as `waves${0 | 1 | 2 | 3 | 4 | 5}`)
        : null,
    };
  }
  if (field === "weather") {
    const raining = r.rain !== null && r.rain >= RAINING_MM;
    return {
      arrow: null,
      sky: skyOf(r, true),
      figure: r.air === null ? "–" : `${Math.round(r.air)}°`,
      unit: null,
      sup: raining ? r.rain!.toFixed(1) : null,
      tint: "stars",
    };
  }
  // Force is said with its figure ("F4"), and needs no unit after it.
  const unit = units === "bft" || r.windKn === null ? null : unitLabel(units);
  if (field === "wind")
    return {
      arrow: r.windKn === null ? null : going(r.from),
      sky: null,
      figure: wind,
      unit,
      sup: null,
      tint: "stars",
    };
  return {
    arrow: r.windKn === null ? null : going(r.from),
    sky: skyOf(r, false),
    figure: wind,
    unit,
    sup: null,
    tint: "stars",
  };
}

/** A pill's parts as one string, to tell when it has changed. */
export const pillKey = (p: PillParts | null) =>
  p === null
    ? ""
    : `${p.arrow ?? ""}|${p.sky ? `${p.sky.icon},${p.sky.dark},${p.sky.first}` : ""}|${p.figure}|${p.unit ?? ""}|${p.sup ?? ""}|${p.tint ?? ""}`;

/** The pill's arrow, pointing up, in a 12-unit box about its centre. */
export const PILL_ARROW = "M0 4.6V-4.4M-2.7 -1.6L0 -4.8L2.7 -1.6";

/** A glyph's part as SVG: its paints as classes, for the stylesheet to colour. */
function glyphPart(part: GlyphDef[number]): string {
  if ("text" in part) return "";
  const cls = [
    part.fill ? `f-${part.fill}` : "",
    part.stroke ? `s-${part.stroke}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const attrs = [
    cls ? ` class="${cls}"` : "",
    part.width ? ` stroke-width="${part.width}"` : "",
    part.dash ? ` stroke-dasharray="${part.dash}"` : "",
    part.opacity !== undefined ? ` opacity="${part.opacity}"` : "",
  ].join("");
  return "d" in part
    ? `<path d="${part.d}"${attrs}/>`
    : `<circle cx="${part.cx}" cy="${part.cy}" r="${part.r}"${attrs}/>`;
}

/** The most letters of a spot's name that a pill has room for. */
const NAME_ROOM = 18;

/** A spot's name on its pill: its first words, where the whole is too long. */
export function pillName(name: string): string {
  if (name.length <= NAME_ROOM) return name;
  // The dots take a letter's room.
  const cut = name.slice(0, NAME_ROOM - 1);
  const words = cut.slice(0, Math.max(0, cut.lastIndexOf(" ")));
  return `${(words.length > 5 ? words : cut).replace(/[\s,(–—-]+$/, "")}…`;
}

/**
 * The stars a pill's disc says: its wave stars with Waves on, else the wind's
 * (`stars`, null in the dark or before it is rated, for no disc).
 */
export const pillStars = (p: PillParts, stars: number | null) =>
  p.tint === "stars" ? stars : p.tint ? Number(p.tint.slice(5)) : null;

/**
 * A pill's parts as its markup: the stars in their disc and the spot's name,
 * then the arrow, the figure, its unit, the raised figure and the sky, in the
 * order the field has them. Coloured by the stylesheet (src/map.css), lit or
 * not.
 */
export function pillHtml(
  p: PillParts | null,
  spot: { name: string; stars: number | null },
): string {
  if (!p) return "";
  const sky = p.sky
    ? `<svg class="lt-sky" viewBox="0 0 24 24">${skyGlyph(p.sky.icon, p.sky.dark).map(glyphPart).join("")}</svg>`
    : "";
  const arrow =
    p.arrow === null
      ? ""
      : `<svg class="lt-pa" viewBox="-6 -6 12 12"><g transform="rotate(${p.arrow})"><path d="${PILL_ARROW}"/></g></svg>`;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const stars = pillStars(p, spot.stars);
  return [
    stars === null ? "" : `<b class="lt-disc">${stars}</b>`,
    `<span class="lt-name">${esc(pillName(spot.name))}</span>`,
    p.sky?.first ? sky : "",
    arrow,
    `<b class="lt-kn">${esc(p.figure)}</b>`,
    p.unit ? `<span class="lt-u">${esc(p.unit)}</span>` : "",
    p.sup ? `<sup class="lt-gu">${esc(p.sup)}</sup>` : "",
    p.sky && !p.sky.first ? sky : "",
  ].join("");
}

/** How fine a sky is, for choosing between spots: the sun high, rain low. */
const FINE: Record<WeatherIcon, number> = {
  clear: 10,
  partly: 7,
  cloudy: 4,
  fog: 3,
  drizzle: 2,
  showers: 2,
  rain: 1,
  snow: 1,
  thunder: 0,
};

/**
 * The figure a spot's pill is about, as a number to rank spots by where the
 * map has room for a few pills only (./pillBest.ts): the wind with none on,
 * Wind or Tide, the wave's face with Waves (none inland), and with Weather how
 * fine the sky is, less the rain. Null where nothing is known.
 */
export function pillFigure(field: PillField, r: PillReading): number | null {
  if (field === "waves")
    return r.inland || !r.sea ? null : seaFace(r.sea, r.facing ?? null).height;
  if (field === "weather")
    return r.sky === null && r.rain === null
      ? null
      : (r.sky ? FINE[r.sky] : 5) - (r.rain ?? 0);
  return r.windKn;
}
