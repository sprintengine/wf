/**
 * What is at a spot besides its forecast, on the finder's map and the full
 * chart: the items the site's parts put on the map (./mapItems.ts).
 *
 * At rest an item is a circle tucked behind the right-hand end of the spot's
 * pill, the pill's own height so that their curves match, a second one behind
 * it and a third behind that. A spot with no pill has its circles on the spot.
 * Under the pointer, or tapped, the pill and its circles go into a small
 * bullseye on the spot, and one fine line comes out of it and splits to a list:
 * the forecast first, where there was a pill, then a row for each item. A
 * press on the forecast opens the spot, as the pill does.
 *
 * From far out on the full chart, where a county's label stands for its spots
 * (./countyLabels.ts), their items are behind the label in the same way.
 *
 * Laid out where the camera rests, once the pills and the labels are
 * (`MARKS_EVENT`), and moved with the map in between. Looks and timings are
 * ./spotStacks.css; the sums are ./stackPlace.ts.
 */
import type * as maplibregl from "maplibre-gl";
import type { LightState } from "./lights";
import {
  MARKS_EVENT,
  mapItems,
  pressItem,
  onMapItems,
  type ItemFace,
  type PlacedItem,
} from "./mapItems";
import { PILL_ARROW, type PillParts } from "./pillContent";
import type { Box } from "./pillPlace";
import {
  branch,
  circles,
  crowds,
  LINE_FROM,
  listTop,
  LOOSE,
  MOST_ROWS,
  opening,
  pageOf,
  ROWS_FROM,
  type Circle,
} from "./stackPlace";
import { speedShort, unitLabel, type Units } from "./units";
import type { Spot } from "./weather";
import "./spotStacks.css";

/** How long a pointer may be off an open list before it closes. */
const LINGER_MS = 140;
/** The top bar's room over a map that has the whole screen. */
const TOP_ROOM = 60;
const SVG = "http://www.w3.org/2000/svg";

export interface StackView {
  /** The spots at the hour, as their lights have them. */
  lights: ReadonlyMap<string, LightState>;
  units: Units;
  /** The hour the forecast is for, as the page writes it: "13:00". */
  hour: string | null;
  /** The room the map's dock takes at its foot, in pixels. */
  foot: number;
}

export interface SpotStacks {
  update(view: StackView): void;
  destroy(): void;
}

/** A place with items on it, and the mark they are tucked behind. */
interface Place {
  key: string;
  name: string;
  /** The place on the ground its marks are moved with. */
  lngLat: [number, number];
  /** Where it stands on the screen: the pill's middle, or the spot. */
  x: number;
  y: number;
  /** The pill, ring or label, and its size. */
  mark: { el: HTMLElement; w: number; h: number } | null;
  spot: Spot | null;
  items: PlacedItem[];
}

interface Stack {
  place: Place;
  /** What it was drawn from: drawn again only when that changes. */
  key: string;
  root: HTMLElement;
  press: HTMLButtonElement;
  /** From its place on the ground to where it stands. */
  dx: number;
  dy: number;
}

function tag<K extends keyof HTMLElementTagNameMap>(
  name: K,
  cls = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const el = document.createElement(name);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

function strokes(
  viewBox: string,
  paths: readonly string[],
  turn?: number,
): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    if (turn !== undefined) path.setAttribute("transform", `rotate(${turn})`);
    svg.append(path);
  }
  return svg;
}

/** The item's circle; a picture that will not load leaves it plain. */
function circleOf(face: ItemFace, live = false): HTMLElement {
  const el = tag("span", `stack-circle${live ? " is-live" : ""}`);
  el.setAttribute("aria-hidden", "true");
  if ("picture" in face) {
    const img = tag("img");
    img.alt = "";
    img.draggable = false;
    img.addEventListener("error", () => img.remove());
    img.src = face.picture;
    el.append(img);
  } else if ("letters" in face) {
    el.append(tag("b", "", face.letters));
    if (face.background) el.style.background = face.background;
    if (face.ink) el.style.color = face.ink;
  } else el.append(strokes("0 0 24 24", face.icon));
  return el;
}

const placeKey = (item: PlacedItem) =>
  "spotId" in item.place ? `spot:${item.place.spotId}` : `own:${item.place.id}`;

export function createSpotStacks(
  map: maplibregl.Map,
  spots: readonly Spot[],
  /** The forecast's row pressed. */
  onForecast: (spot: Spot) => void,
): SpotStacks {
  const box = map.getContainer();
  const byId = new Map(spots.map((spot) => [spot.id, spot]));
  const layer = tag("div", "map-stacks");
  layer.setAttribute("role", "group");
  layer.setAttribute("aria-label", "At the spots");
  map.getCanvasContainer().append(layer);

  let stacks: Stack[] = [];
  let view: StackView | null = null;
  /** The list held open by a press, and the one the pointer is on. */
  let pinned: string | null = null;
  let hovered: string | null = null;
  let onKeys: string | null = null;
  let page = 0;
  let late = 0;
  let queued = 0;

  const isOpen = (key: string) =>
    key === pinned || key === hovered || key === onKeys;

  /** Opening and closing only change classes, so the marks move. */
  const show = () => {
    for (const { place, root, press } of stacks) {
      const open = isOpen(place.key);
      root.classList.toggle("is-open", open);
      press.setAttribute("aria-expanded", String(open));
      place.mark?.el.classList.toggle("is-away", open);
    }
  };
  const close = () => {
    clearTimeout(late);
    pinned = hovered = onKeys = null;
    show();
    // Back to the first page, once it is out of sight.
    if (page) {
      page = 0;
      queue();
    }
  };

  /** Every place with something on it, and the mark it is behind. */
  const places = (frame: DOMRect): Place[] => {
    const out = new Map<string, Place>();
    const markOf = (el: HTMLElement | null, ring = false) => {
      const r = el?.getBoundingClientRect();
      if (!el || !r?.width) return null;
      return {
        el,
        // A light's button is a little wider than the ring it draws.
        w: ring ? 18 : el.offsetWidth,
        h: ring ? 18 : el.offsetHeight,
        x: r.left + r.width / 2 - frame.left,
        y: r.top + r.height / 2 - frame.top,
      };
    };
    const far =
      box.classList.contains("z-lo") && box.classList.contains("has-counties");
    for (const item of mapItems()) {
      let key = placeKey(item);
      let name: string;
      let lngLat: [number, number];
      let spot: Spot | null = null;
      let mark: ReturnType<typeof markOf> = null;
      if ("spotId" in item.place) {
        spot = byId.get(item.place.spotId) ?? null;
        if (!spot) continue;
        name = spot.name;
        lngLat = [spot.lon, spot.lat];
        if (far) {
          const county = spot.county
            ? box.querySelector<HTMLElement>(
                `.county[data-county="${CSS.escape(spot.county)}"]:not(.is-out)`,
              )
            : null;
          if (county) {
            key = `county:${spot.county}`;
            name = spot.county!;
            spot = null;
            mark = markOf(county);
          }
        } else {
          const light = box.querySelector<HTMLElement>(
            `.lt[data-spot-id="${CSS.escape(spot.id)}"]`,
          );
          const plain = box.classList.contains("is-plain");
          if (light && (!plain || light.classList.contains("lt-pilled")))
            mark = markOf(light, !plain);
        }
      } else {
        name = item.place.name;
        lngLat = [item.place.lon, item.place.lat];
      }
      const had = out.get(key);
      if (had) {
        had.items.push(item);
        continue;
      }
      const at = mark ?? map.project(lngLat);
      const { x, y } = { x: Math.round(at.x), y: Math.round(at.y) };
      out.set(key, { key, name, lngLat, x, y, mark, spot, items: [item] });
    }
    const all = [...out.values()];
    return [
      ...all.filter((place) => place.mark),
      ...crowds(all.filter((place) => !place.mark)).map(([first, ...rest]) => ({
        ...first,
        items: [first, ...rest].flatMap((place) => place.items),
      })),
    ];
  };

  /** The county's own row, for a label its spots are behind: it flies there, as the label does. */
  const countyRow = ({ name, mark }: Place): HTMLElement => {
    const el = mark!.el;
    const row = tag("button", "stack-row");
    row.type = "button";
    row.dataset.row = "county";
    const disc = el.querySelector<HTMLElement>(".county-stars");
    const face = tag("span", "stack-circle is-wind");
    face.setAttribute("aria-hidden", "true");
    if (disc) {
      const paint = getComputedStyle(disc);
      face.style.background = paint.backgroundColor;
      face.style.color = paint.color;
      face.append(...[...disc.childNodes].map((node) => node.cloneNode(true)));
    }
    const words = tag("span", "stack-words", name);
    const wind = el.querySelector(".county-wind")?.textContent;
    if (wind) words.append(tag("small", "", wind));
    row.append(face, words);
    row.addEventListener("click", () => {
      close();
      el.click();
    });
    return row;
  };

  /** The forecast's own row: what the pill said, in the pill's colour. */
  const forecastRow = (place: Place): HTMLElement | null => {
    const { spot, mark } = place;
    const state = spot && view?.lights.get(spot.id);
    if (!spot || !mark || !state || state.pending || !view) return null;
    const { units } = view;
    const said: Pick<PillParts, "arrow" | "figure" | "unit" | "sup"> =
      state.pill ?? {
        arrow: state.from === null ? null : state.from + 180,
        figure: state.windKn === null ? "–" : speedShort(state.windKn, units),
        unit:
          state.windKn === null || units === "bft" ? null : unitLabel(units),
        sup: state.gustKn == null ? null : speedShort(state.gustKn, units),
      };
    const row = tag("button", "stack-row");
    row.type = "button";
    row.dataset.row = "forecast";
    const face = tag("span", "stack-circle is-wind");
    face.setAttribute("aria-hidden", "true");
    const pill = mark.el.querySelector<HTMLElement>(".lt-pill");
    const ring = mark.el.querySelector(".lt-ring");
    const paint =
      box.classList.contains("is-plain") && pill
        ? {
            fill: getComputedStyle(pill).backgroundColor,
            ink: getComputedStyle(pill).color,
          }
        : ring
          ? { fill: getComputedStyle(ring).fill, ink: "" }
          : null;
    // A wind off the shore keeps its red arrow, on the dark it is drawn on.
    const off = mark.el.matches(".off, .xoff");
    const none =
      !paint ||
      paint.fill === "none" ||
      (box.classList.contains("is-plain") &&
        !mark.el.matches(".lt-tint:not(.s0, .dark, .pending), .lt-wave, .sel"));
    face.style.background = off
      ? "var(--map-pill)"
      : none
        ? "var(--map-pill-none)"
        : paint.fill;
    face.style.color = off
      ? "var(--map-pill-off)"
      : (!none && paint.ink) || "var(--map-pill-ink)";
    if (said.arrow !== null)
      face.append(
        strokes("-6 -6 12 12", [PILL_ARROW], Math.round(said.arrow) % 360),
      );
    const words = tag(
      "span",
      "stack-words",
      `${said.figure}${said.unit ? ` ${said.unit}` : ""}`,
    );
    if (said.sup) words.append(" ", tag("sup", "", said.sup));
    words.append(
      tag("small", "", view.hour ? `${spot.name}, ${view.hour}` : spot.name),
    );
    row.append(face, words);
    row.addEventListener("click", () => {
      close();
      onForecast(spot);
    });
    return row;
  };

  const itemRow = (item: PlacedItem): HTMLElement => {
    const row = tag("button", "stack-row");
    row.type = "button";
    row.dataset.row = `${item.source}:${item.id}`;
    const words = tag("span", "stack-words", item.title);
    if (item.detail) words.append(tag("small", "", item.detail));
    row.append(circleOf(item.face, item.live), words);
    row.addEventListener("click", () => {
      close();
      pressItem(item);
    });
    return row;
  };

  const build = (place: Place, room: Box, marks: readonly Box[]): Stack => {
    const { items, mark, x, y } = place;
    const root = tag("div", `stack${mark ? " has-pill" : ""}`);
    root.dataset.stack = place.key;
    const seen = circles(items.length, { x, y }, mark, room, marks);
    seen.forEach((circle: Circle, i) => {
      const { face, live } = items[i];
      const el = circleOf(face, live);
      const size = circle.size;
      el.style.cssText += `;left:${circle.x - size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;z-index:${seen.length - i}`;
      // Room for one letter where only an edge of it shows, or for three.
      if (
        "letters" in face &&
        (circle.cut !== null || [...face.letters].length > 3)
      )
        el.querySelector("b")!.textContent = [...face.letters][0] ?? "";
      if (circle.cut === null && i > 0) el.classList.add("is-under");
      if (circle.cut !== null) {
        el.classList.add("is-tucked");
        el.classList.toggle("is-left", circle.x < 0);
        // A hair of the map between the two curves.
        const hole = size / 2 + 1.5;
        el.style.maskImage = `radial-gradient(circle at ${circle.cut}px 50%, transparent ${hole}px, black ${hole + 0.6}px)`;
      } else if (live && i === 0) {
        const glow = tag("i", "stack-glow");
        glow.style.cssText = `left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px`;
        root.append(glow);
      }
      root.append(el);
    });

    // One button over the mark and its circles.
    const left = Math.min(
      mark ? -mark.w / 2 : -LOOSE / 2,
      ...seen.map((c) => c.x - c.size / 2),
    );
    const right = Math.max(
      mark ? mark.w / 2 : LOOSE / 2,
      ...seen.map((c) => c.x + c.size / 2),
    );
    const high = Math.max(38, mark?.h ?? 0);
    const wide = Math.max(38, right - left);
    const press = tag("button", "stack-press");
    press.type = "button";
    press.setAttribute(
      "aria-label",
      `${place.name}: ${items.map((item) => item.title).join(", ")}`,
    );
    press.style.cssText = `left:${(left + right - wide) / 2}px;top:${-high / 2}px;width:${wide}px;height:${high}px`;
    press.addEventListener("click", () => {
      // The only thing there: the press is for it.
      if (!mark && items.length === 1) {
        close();
        pressItem(items[0]);
        return;
      }
      if (pinned === place.key) {
        close();
        press.blur();
        return;
      }
      pinned = place.key;
      show();
    });

    const { side, wide: rowWide } = opening(x, room);
    const list = tag("div", `stack-list${side < 0 ? " is-left" : ""}`);
    list.style.cssText =
      side > 0
        ? `left:${LINE_FROM}px;padding-left:${ROWS_FROM - LINE_FROM}px`
        : `right:${LINE_FROM}px;padding-right:${ROWS_FROM - LINE_FROM}px`;
    const { shown, more } = pageOf(items, page);
    const forecast =
      mark && !place.spot ? countyRow(place) : forecastRow(place);
    const rows = [...(forecast ? [forecast] : []), ...shown.map(itemRow)];
    if (more) {
      const next = tag("button", "stack-row is-more", `${more} more`);
      next.type = "button";
      next.dataset.row = "more";
      next.addEventListener("click", () => {
        pinned = place.key;
        page++;
        layout();
        layer
          .querySelector<HTMLElement>(".stack.is-open [data-row='more']")
          ?.focus({ preventScroll: true });
      });
      rows.push(next);
    }
    for (const row of rows) row.style.maxWidth = `${rowWide}px`;
    list.append(...rows);
    const lines = document.createElementNS(SVG, "svg");
    lines.setAttribute("class", "stack-lines");
    lines.setAttribute("aria-hidden", "true");
    const eye = tag("i", "stack-eye");
    root.append(eye, lines, press, list);
    layer.append(root);

    // With the rows' heights known: the list's place, and the line to each.
    list.style.top = `${listTop(y, list.offsetHeight, room)}px`;
    rows.forEach((row, i) => {
      const to = list.offsetTop + row.offsetTop + row.offsetHeight / 2;
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("pathLength", "1");
      path.setAttribute("d", branch(to, side));
      path.style.setProperty("--i", String(i));
      lines.append(path);
      // Each row starts on the bullseye, so the list opens out of the place.
      row.style.setProperty("--i", String(i));
      row.style.setProperty("--dx", `${-side * 26}px`);
      row.style.setProperty("--dy", `${-to * 0.75}px`);
      row.style.transformOrigin = `${side > 0 ? "0" : "100%"} 50%`;
    });

    root.addEventListener("focusin", (event) => {
      if (!(event.target as Element).matches(":focus-visible")) return;
      onKeys = place.key;
      show();
    });
    root.addEventListener("focusout", (event) => {
      if (root.contains(event.relatedTarget as Node | null)) return;
      if (onKeys !== place.key) return;
      onKeys = null;
      show();
    });
    const at = map.project(place.lngLat);
    return { place, key: "", root, press, dx: x - at.x, dy: y - at.y };
  };

  const moveAll = () => {
    for (const { place, root, dx, dy } of stacks) {
      const { x, y } = map.project(place.lngLat);
      root.style.transform = `translate(${x + dx}px, ${y + dy}px)`;
    }
  };

  /** What a stack is drawn from, as one string. */
  const keyOf = (place: Place) => {
    const { items, mark, spot, x, y } = place;
    const state = spot && mark ? view?.lights.get(spot.id) : null;
    return JSON.stringify([
      items.length > MOST_ROWS && page,
      x,
      y,
      mark && [
        mark.w,
        mark.h,
        mark.el.className.replace(/ ?(has-stack|is-away)/g, ""),
      ],
      state && [
        state.pill ?? [state.windKn, state.gustKn, state.from],
        state.stars,
      ],
      mark && !spot && mark.el.textContent,
      view?.units,
      view?.hour,
      view?.foot,
      document.documentElement.dataset.theme,
      items.map(({ onPress: _, ...rest }) => rest),
    ]);
  };

  const layout = () => {
    if (map.isMoving()) return;
    const frame = box.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const whole = frame.top < 1;
    const room: Box = {
      l: 0,
      t: whole ? TOP_ROOM : 0,
      r: frame.width,
      b: frame.height - (view?.foot ?? 0),
    };
    const next = places(frame).filter(
      ({ x, y }) => x >= 0 && x <= frame.width && y >= 0 && y <= room.b,
    );
    const pills: { el: Element; box: Box }[] = [
      ...box.querySelectorAll(".lt.lt-pilled, .county:not(.is-out)"),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        el,
        box: {
          l: r.left - frame.left,
          t: r.top - frame.top,
          r: r.right - frame.left,
          b: r.bottom - frame.top,
        },
      };
    });
    const had = new Map(stacks.map((stack) => [stack.place.key, stack]));
    stacks = next.map((place) => {
      const key = keyOf(place);
      const old = had.get(place.key);
      const same =
        old?.key === key &&
        old.place.items.every(
          (item, i) => item.onPress === place.items[i].onPress,
        );
      if (same) {
        had.delete(place.key);
        old.place = place;
        return old;
      }
      const stack = build(
        place,
        room,
        pills.filter(({ el }) => el !== place.mark?.el).map((p) => p.box),
      );
      stack.key = key;
      return stack;
    });
    for (const { root, place } of had.values()) {
      root.remove();
      place.mark?.el.classList.remove("has-stack", "is-away");
    }
    for (const { place } of stacks) place.mark?.el.classList.add("has-stack");
    // Gone from the map, it is no longer the one open.
    const there = new Set(stacks.map(({ place }) => place.key));
    if (pinned && !there.has(pinned)) pinned = null;
    if (hovered && !there.has(hovered)) hovered = null;
    if (onKeys && !there.has(onKeys)) onKeys = null;
    moveAll();
    show();
  };
  const queue = () => {
    queued ||= requestAnimationFrame(() => {
      queued = 0;
      layout();
    });
  };

  const stackAt = (target: EventTarget | null) =>
    (target as Element | null)?.closest?.<HTMLElement>(".stack")?.dataset
      .stack ?? null;
  const onOver = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || map.isMoving()) return;
    const at = stackAt(event.target);
    clearTimeout(late);
    if (at === hovered) return;
    if (at) {
      hovered = at;
      show();
      return;
    }
    late = window.setTimeout(() => {
      hovered = null;
      show();
    }, LINGER_MS);
  };
  const onLeave = () => {
    clearTimeout(late);
    if (!hovered) return;
    hovered = null;
    show();
  };
  // The map's own presses are not for it while the pointer is on a stack, and
  // the first press away from a list held open only closes it.
  const onClick = (event: MouseEvent) => {
    if (!layer.contains(event.target as Node)) return;
    event.stopPropagation();
    // Between the bullseye and the rows is as good as on the bullseye.
    if ((event.target as Element).matches(".stack-list")) close();
  };
  const onAway = (event: MouseEvent) => {
    if (!pinned || layer.contains(event.target as Node)) return;
    const inMap = map.getCanvasContainer().contains(event.target as Node);
    close();
    if (inMap) event.stopPropagation();
  };
  const onDown = (event: MouseEvent) => event.preventDefault();
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !(pinned || hovered || onKeys)) return;
    event.stopPropagation();
    const within = layer.contains(document.activeElement);
    const open = stacks.find(({ place }) => isOpen(place.key));
    close();
    if (within) open?.press.focus({ preventScroll: true });
    // Focused again, it would open again: Escape is the last word.
    onKeys = null;
    show();
  };

  layer.addEventListener("click", onClick);
  layer.addEventListener("dblclick", onClick);
  layer.addEventListener("mousedown", onDown);
  box.addEventListener("pointerover", onOver);
  box.addEventListener("pointerleave", onLeave);
  window.addEventListener("click", onAway, true);
  window.addEventListener("keydown", onKey, true);
  map.on("movestart", close);
  map.on("move", moveAll);
  map.on("moveend", queue);
  map.on("resize", queue);
  box.addEventListener(MARKS_EVENT, queue);
  const themes = new MutationObserver(queue);
  themes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const stop = onMapItems(queue);
  queue();

  return {
    update(next) {
      view = next;
      queue();
    },
    destroy() {
      cancelAnimationFrame(queued);
      clearTimeout(late);
      stop();
      themes.disconnect();
      box.removeEventListener("pointerover", onOver);
      box.removeEventListener("pointerleave", onLeave);
      box.removeEventListener(MARKS_EVENT, queue);
      window.removeEventListener("click", onAway, true);
      window.removeEventListener("keydown", onKey, true);
      map.off("movestart", close);
      map.off("move", moveAll);
      map.off("moveend", queue);
      map.off("resize", queue);
      for (const { place } of stacks)
        place.mark?.el.classList.remove("has-stack", "is-away");
      layer.remove();
    },
  };
}
