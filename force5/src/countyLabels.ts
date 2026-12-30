/**
 * The full chart from far out: one label for each county with spots, in place
 * of every spot's own ring. A coast of a hundred and fifty rings said less
 * than a few of them would, so from the national zoom (`z-lo`, ./WindMap.tsx)
 * a county is a pill with the most stars any of its spots has at the hour,
 * its name, the wind across its spots from least to most, and the way it
 * blows at the best of them. Zoomed in, the spots are back; a press on a
 * county flies there.
 *
 * MapLibre's own markers, as the weather stations are (./readingPills.ts).
 * Where the camera rests they are laid out so that none stands on another or
 * on the map's controls, the county with the most spots first: one with no
 * room beside its coast is its stars alone, and one with no room for that is
 * left out until the map is closer.
 */
import * as maplibregl from "maplibre-gl";
import { nextLight, type Way } from "./lightHit";
import type { LightState } from "./lights";
import { MARKS_EVENT } from "./mapItems";
import { arrowSvg, part } from "./mapCard";
import { speedShort, speedWords, unitLabel, type Units } from "./units";
import { compass, type Spot } from "./weather";

/** A county, as its spots are at the hour shown. */
export interface County {
  name: string;
  spots: readonly Spot[];
  /** The middle of its spots, where its label stands. */
  lon: number;
  lat: number;
  /** The most stars any of its spots has, or null where none is rated: after dark, or not worked out yet. */
  stars: number | null;
  /** Every spot of it with a reading is in the dark. */
  dark: boolean;
  /** The least and the most wind across its spots, in knots, or null. */
  wind: readonly [number, number] | null;
  /** Where the wind blows from at the best of them. */
  from: number | null;
}

/** The counties of a set of spots at the hour, by name. */
export function countiesOf(
  spots: readonly Spot[],
  lights: ReadonlyMap<string, LightState>,
): County[] {
  const by = new Map<string, Spot[]>();
  for (const spot of spots) {
    if (!spot.county) continue;
    const list = by.get(spot.county);
    if (list) list.push(spot);
    else by.set(spot.county, [spot]);
  }
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, own]) => {
      const states = own.flatMap((spot) => {
        const state = lights.get(spot.id);
        return state && !state.pending ? [state] : [];
      });
      const best = states.reduce<LightState | null>(
        (top, state) =>
          !top ||
          (state.stars ?? -1) > (top.stars ?? -1) ||
          (state.stars === top.stars &&
            (state.windKn ?? -1) > (top.windKn ?? -1))
            ? state
            : top,
        null,
      );
      const knots = states.flatMap((s) =>
        s.windKn === null ? [] : [s.windKn],
      );
      return {
        name,
        spots: own,
        lon: own.reduce((sum, s) => sum + s.lon, 0) / own.length,
        lat: own.reduce((sum, s) => sum + s.lat, 0) / own.length,
        stars: best?.stars ?? null,
        dark: states.length > 0 && states.every((state) => state.dark),
        wind: knots.length ? [Math.min(...knots), Math.max(...knots)] : null,
        from: best?.from ?? null,
      };
    });
}

/** "13–16 kn", "14 kn" where they are one figure, "F4–F5" in Force. */
export function windRange(
  wind: readonly [number, number] | null,
  units: Units,
): string {
  if (!wind) return "";
  const [least, most] = wind.map((kn) => speedShort(kn, units));
  const unit = units === "bft" ? "" : ` ${unitLabel(units)}`;
  return `${least === most ? least : `${least}–${most}`}${unit}`;
}

/** The label read aloud: "Kerry, 12 spots: up to 5 stars, 16 to 20 knots, from SW". */
export function countyWords(county: County, units: Units): string {
  const n = county.spots.length;
  const said = [
    county.dark
      ? "after dark"
      : county.stars === null
        ? ""
        : county.stars === 0
          ? "no stars"
          : `up to ${county.stars} ${county.stars === 1 ? "star" : "stars"}`,
    county.wind
      ? speedShort(county.wind[0], units) === speedShort(county.wind[1], units)
        ? speedWords(county.wind[1], units)
        : `${speedShort(county.wind[0], units)} to ${speedWords(county.wind[1], units)}`
      : "",
    county.from === null ? "" : `from ${compass(county.from)}`,
  ].filter(Boolean);
  return `${county.name}, ${n} ${n === 1 ? "spot" : "spots"}${said.length ? `: ${said.join(", ")}` : ""}`;
}

/** A box on the screen: a label's, or what no label may stand on. */
export interface LabelBox {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** Where a label stands: its middle, and whether it is its stars alone. */
export interface Placed {
  x: number;
  y: number;
  small: boolean;
}

/** Clear room between two labels, and how far a label may stand off its county's middle. */
const GAP = 4;
const NUDGES = [
  [0, 0],
  [0, -6],
  [0, 6],
  [0, -13],
  [0, 13],
  [0, -22],
  [0, 22],
  [-34, 0],
  [34, 0],
  [-34, -22],
  [34, -22],
  [-34, 22],
  [34, 22],
  [0, -44],
  [0, 44],
  [-68, 0],
  [68, 0],
  [-34, -44],
  [34, -44],
  [-34, 44],
  [34, 44],
  [-68, -44],
  [68, -44],
  [-68, 44],
  [68, 44],
] as const;

/**
 * Each label's place, in the order given: at its own point or a little off
 * it, clear of `taken`, of the ones before it and inside `room`; its stars
 * alone (`small` across) where the whole of it has no place; null where that
 * has none either.
 */
export function placeCounties(
  items: readonly { x: number; y: number; w: number; h: number }[],
  small: number,
  room: LabelBox,
  taken: readonly LabelBox[],
): (Placed | null)[] {
  const boxes = [...taken];
  const fits = (x: number, y: number, w: number, h: number) => {
    const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 };
    if (box.l < room.l || box.t < room.t || box.r > room.r || box.b > room.b)
      return null;
    return boxes.some(
      (b) =>
        box.l < b.r + GAP &&
        b.l < box.r + GAP &&
        box.t < b.b + GAP &&
        b.t < box.b + GAP,
    )
      ? null
      : box;
  };
  return items.map(({ x, y, w, h }) => {
    for (const isSmall of [false, true])
      for (const [dx, dy] of NUDGES) {
        const box = isSmall
          ? fits(x + dx, y + dy, small, small)
          : fits(x + dx, y + dy, w, h);
        if (!box) continue;
        boxes.push(box);
        return { x: x + dx, y: y + dy, small: isSmall };
      }
    return null;
  });
}

export interface CountyLabels {
  /** The counties at the hour, in the rider's units. */
  update(counties: readonly County[], units: Units): void;
  /** The dock's room at the map's foot. */
  foot(room: number): void;
  destroy(): void;
}

interface Label {
  marker: maplibregl.Marker;
  el: HTMLButtonElement;
  disc: HTMLElement;
  wind: HTMLElement;
  arrow: ReturnType<typeof arrowSvg>;
  county: County;
  key: string;
  /** Where it stands on the screen, or null where it has no room. */
  at: Placed | null;
}

/** On the map's box: riders' avatars came, went or moved, and the labels make room. */
export const AVATARS_EVENT = "avatars";

/** The top bar's room, and the screen's edges'. */
const TOP_ROOM = 68;
const EDGE = 8;
/** A label that is its stars alone, across. */
const SMALL = 34;

const SVG = "http://www.w3.org/2000/svg";
/** A new moon, for a county after dark: no stars are given then. */
function moon() {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "county-moon");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z");
  svg.append(path);
  return svg;
}

export function createCountyLabels(
  map: maplibregl.Map,
  /** A county pressed; `keys` when it was by the keyboard. */
  onOpen: (county: County, keys: boolean) => void,
): CountyLabels {
  const labels = new Map<string, Label>();
  let units: Units = "kn";
  let footRoom = 0;
  const box = map.getContainer();
  /** From here on the spots' own rings are hidden while the map is far out (src/map.css). */
  box.classList.add("has-counties");

  const make = (county: County): Label => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "county";
    el.dataset.county = county.name;
    const disc = part("span", "county-stars");
    const words = part("span", "county-words");
    const wind = part("span", "county-wind");
    words.append(part("b", "county-name", county.name), wind);
    const arrow = arrowSvg(null);
    el.append(disc, words, arrow.svg);
    const label: Label = {
      marker: new maplibregl.Marker({
        element: el,
        anchor: "center",
      }).setLngLat([county.lon, county.lat]),
      el,
      disc,
      wind,
      arrow,
      county,
      key: "",
      at: null,
    };
    el.tabIndex = -1;
    el.addEventListener("click", (event) => {
      // Not the map's own: a press here reads no point's forecast.
      event.stopPropagation();
      onOpen(label.county, !event.detail);
    });
    el.addEventListener("keydown", (event) => onKey(event, label));
    el.addEventListener("focus", () => rove(label));
    el.addEventListener("mousedown", (event) => event.preventDefault());
    return label;
  };

  const layout = () => {
    if (!box.classList.contains("z-lo")) return;
    const frame = box.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const walls = [
      ...document.querySelectorAll("[data-map-wall]"),
      ...box.querySelectorAll(".lt.sel, .map-you, .session-mark"),
    ].flatMap((wall) => {
      const r = wall.getBoundingClientRect();
      return r.width && r.height
        ? [
            {
              l: r.left - frame.left,
              t: r.top - frame.top,
              r: r.right - frame.left,
              b: r.bottom - frame.top,
            },
          ]
        : [];
    });
    const order = [...labels.values()].sort(
      (a, b) =>
        b.county.spots.length - a.county.spots.length ||
        a.county.name.localeCompare(b.county.name),
    );
    // Measured whole, whatever it was last: `is-small` hides its words.
    for (const { el } of order) el.classList.remove("is-small", "is-out");
    const items = order.map(({ el, county }) => {
      const { x, y } = map.project([county.lon, county.lat]);
      return { x, y, w: el.offsetWidth, h: el.offsetHeight };
    });
    const placed = placeCounties(
      items,
      SMALL,
      {
        l: EDGE,
        t: TOP_ROOM,
        r: frame.width - EDGE,
        b: frame.height - footRoom - EDGE,
      },
      walls,
    );
    order.forEach(({ el, marker }, i) => {
      const at = placed[i];
      order[i].at = at;
      el.classList.toggle("is-out", !at);
      el.classList.toggle("is-small", !!at?.small);
      marker.setOffset(at ? [at.x - items[i].x, at.y - items[i].y] : [0, 0]);
    });
    rove();
    box.dispatchEvent(new Event(MARKS_EVENT));
  };
  /**
   * The counties are one stop on Tab, as the lights are (./lights.ts): the
   * one the keys were last on while it shows, else the northernmost. The
   * arrows walk them, and Escape leaves them for the chart.
   */
  let stop: Label | undefined;
  const rove = (to?: Label) => {
    const shown = [...labels.values()].filter((label) => label.at);
    const next =
      to ??
      shown.find(({ el }) => el === document.activeElement) ??
      shown.find((label) => label === stop) ??
      shown.sort((a, b) => a.at!.y - b.at!.y)[0];
    for (const { el } of labels.values()) el.tabIndex = -1;
    stop = next;
    if (stop) stop.el.tabIndex = 0;
  };
  const ARROWS: Record<string, Way> = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
  };
  const onKey = (event: KeyboardEvent, from: Label) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const way = ARROWS[event.key];
    if (!way && event.key !== "Escape") return;
    // Not the chart's own: it pans on the arrows.
    event.preventDefault();
    event.stopPropagation();
    if (!way) {
      map.getCanvas().focus();
      return;
    }
    if (!from.at) return;
    const id = nextLight(
      [...labels].flatMap(([id, { at }]) =>
        at ? [{ id, x: at.x, y: at.y }] : [],
      ),
      { id: from.county.name, x: from.at.x, y: from.at.y },
      way,
    );
    const to = id ? labels.get(id) : undefined;
    if (!to) return;
    rove(to);
    to.el.focus({ preventScroll: true });
  };
  let queued = 0;
  const queue = () => {
    queued ||= requestAnimationFrame(() => {
      queued = 0;
      if (!map.isMoving()) layout();
    });
  };
  map.on("moveend", layout);
  box.addEventListener(AVATARS_EVENT, queue);

  return {
    update(counties, u) {
      units = u;
      const want = new Set<string>();
      for (const county of counties) {
        want.add(county.name);
        let label = labels.get(county.name);
        if (!label) {
          label = make(county);
          labels.set(county.name, label);
          label.marker.addTo(map);
        }
        label.county = county;
        const words = countyWords(county, units);
        const key = `${words}|${county.dark}|${county.from}`;
        if (key === label.key) continue;
        label.key = key;
        label.el.setAttribute("aria-label", words);
        label.el.title = words;
        for (let n = 0; n <= 5; n++)
          label.el.classList.toggle(`s${n}`, county.stars === n);
        if (county.dark) label.disc.replaceChildren(moon());
        else label.disc.textContent = `${county.stars ?? ""}`;
        label.wind.textContent = windRange(county.wind, units);
        label.arrow.svg.style.display = county.from === null ? "none" : "";
        if (county.from !== null)
          label.arrow.turn.setAttribute(
            "transform",
            `rotate(${Math.round(county.from + 180)})`,
          );
      }
      for (const [name, label] of labels) {
        if (want.has(name)) continue;
        label.marker.remove();
        labels.delete(name);
      }
      queue();
    },
    foot(room) {
      footRoom = room;
      queue();
    },
    destroy() {
      cancelAnimationFrame(queued);
      map.off("moveend", layout);
      box.removeEventListener(AVATARS_EVENT, queue);
      box.classList.remove("has-counties");
      for (const { marker } of labels.values()) marker.remove();
      labels.clear();
    },
  };
}
