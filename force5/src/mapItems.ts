/**
 * What the parts of the site put on the map at a spot besides its forecast:
 * an event, a shared session, something lost or found. A part puts its items
 * here under a name of its own, whole each time, and the map draws them all in
 * one way (./spotStacks.ts): tucked behind the spot's pill, opening out to a
 * list. The map knows nothing of what they are.
 *
 * With nothing put here the map loads none of the code that draws them.
 */

/** Where an item is: a spot of the catalogue, or a place of its own. */
export type ItemPlace =
  | { spotId: string }
  | {
      /** The same for every item at this one place. */
      id: string;
      lon: number;
      lat: number;
      /** Said to a screen reader: "Near Tramore". */
      name: string;
    };

/** What the item's circle holds. */
export type ItemFace =
  | { picture: string }
  /** A letter or a short word, or strokes in a 24-unit box as the site's icons
      are drawn, on `background` (any CSS colour). */
  | { letters: string; background: string; ink: string }
  | { icon: readonly string[]; background: string; ink: string };

export interface MapItem {
  /** Its own among its source's. */
  id: string;
  place: ItemPlace;
  face: ItemFace;
  /** The row's first line. */
  title: string;
  /** Its second, quieter, and its last: a time, a figure or two. */
  detail: string;
  /** On now: a pink ring that glows slowly. */
  live?: boolean;
  /** The row pressed, or the circle where it is the only one. The list has closed. */
  onPress: (id: string) => void;
}

/** An item with its source, so that two sources may use one id. */
export interface PlacedItem extends MapItem {
  source: string;
}

/** Said on the map's box once the spots' pills are laid out. */
export const MARKS_EVENT = "marks-laid";

const sources = new Map<string, readonly MapItem[]>();
const listeners = new Set<() => void>();
let all: readonly PlacedItem[] = [];

/**
 * A source's items as they now are, in place of what it had; an empty list
 * takes them off the map. In the order given, after any earlier source's.
 */
export function setMapItems(source: string, items: readonly MapItem[]): void {
  if (!items.length && !sources.has(source)) return;
  if (items.length) sources.set(source, items);
  else sources.delete(source);
  all = [...sources].flatMap(([name, own]) =>
    own.map((item) => ({ ...item, source: name })),
  );
  for (const listener of [...listeners]) listener();
}

export const mapItems = () => all;

/** An item pressed, on the map or in a list: its source opens it. */
export function pressItem(item: PlacedItem): void {
  item.onPress(item.id);
}

/** Told whenever the items change; the answer stops it. */
export function onMapItems(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
