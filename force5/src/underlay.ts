/**
 * The wider picture kept under a field drawn as one picture of the view: the
 * coloured wind's wash (windLayer.ts) and the waves (waveLayer.ts).
 *
 * Each of those paints the view and a third of it past every edge, and paints
 * again once the camera settles. Zoomed in, that picture covers a small box;
 * zoomed back out, before the camera settles, the screen past the box was
 * blank, and the field then came back all at once, as if it had been thrown
 * away and read again. Its data never was (the tiles and frames are kept in
 * memory), only the picture.
 *
 * So the widest picture painted for what is shown (the model, the hour, the
 * colours) is kept as a second image under the field's own: the picture of
 * the view the rider zoomed in from. Where the field's own picture lies, the
 * kept one is cut away, so the two never draw over each other; past its
 * edges, where a zoom or pan out reaches before the field is painted again,
 * the kept one shows what was there. Zoomed back out to that view, the
 * field's new picture is the same picture again.
 *
 * A new hour or model while zoomed in leaves the kept picture showing the
 * last one, so it is hidden at once and drawn again for the new frame, over
 * the same box with the same coast mask, a moment after the scrubbing stops
 * (`REDRAW_MS`): one paint per pause, not per hour scrubbed past.
 *
 * Memory: one picture of the widest view, at the field's own step. A phone's
 * wash is 130 × 281 pixels (146 KB of RGBA, its coast mask as much again), a
 * desktop's 480 × 333 (640 KB); the waves' finer step makes theirs about three
 * times that. One per field, whatever the zoom.
 */
import type { ImageSource, Map as MapLibreMap } from "maplibre-gl";

/**
 * A box of the map and the picture's size over it: columns even in
 * longitude, rows even in Web Mercator, as the map draws an image source.
 */
export interface PictureBox {
  west: number;
  east: number;
  north: number;
  south: number;
  width: number;
  height: number;
}

/** A picture a field painted, and what it shows. */
export interface Picture extends PictureBox {
  /** What it pictures: the model, the hour and anything else drawn by. */
  frame: string;
  /** The map's zoom it was painted at. */
  zoom: number;
  /** RGBA, `width` × `height`. */
  pixels: Uint8ClampedArray;
  /** Whatever else the field needs to paint the box again: its coast mask. */
  mask?: unknown;
}

/** Hidden after a new frame, the kept picture is drawn again this long after the last. */
export const REDRAW_MS = 400;
/**
 * Replaced by a wider picture of the field's own, the kept one is let go this
 * long after: MapLibre loads the field's new image a frame or two after it is
 * given, and till then the old one under it is all that covers the edges.
 */
export const LET_GO_MS = 250;

/**
 * Whether `kept` stays under `next` rather than `next` taking its place: when
 * it was painted further out. A picture at the same zoom or wider replaces
 * it, so a pan keeps the latest, and zooming back out to the view kept makes
 * the new picture the kept one.
 */
export function keepsUnder(
  kept: Pick<Picture, "zoom"> | null,
  next: Pick<Picture, "zoom">,
): kept is Picture {
  return !!kept && kept.zoom < next.zoom - 1e-6;
}

const mercator = (lat: number) =>
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/**
 * The columns and rows of `under` whose pixels' centres lie inside `box`, as
 * [first, last) ranges, or null where none do.
 */
export function coveredBy(
  under: PictureBox,
  box: Pick<PictureBox, "west" | "east" | "north" | "south">,
): { columns: [number, number]; rows: [number, number] } | null {
  const across = (under.east - under.west) / under.width;
  const yN = mercator(under.north);
  const down = (yN - mercator(under.south)) / under.height;
  // Pixel i's centre is at west + (i + 0.5) · across: inside from the first i
  // whose centre is past the box's edge to the last whose centre is before it.
  const first = (edge: number, start: number, step: number) =>
    Math.max(0, Math.ceil((edge - start) / step - 0.5));
  const end = (edge: number, start: number, step: number, size: number) =>
    Math.min(size, Math.floor((edge - start) / step - 0.5) + 1);
  const columns: [number, number] = [
    first(box.west, under.west, across),
    end(box.east, under.west, across, under.width),
  ];
  const rows: [number, number] = [
    first(yN - mercator(box.north), 0, down),
    end(yN - mercator(box.south), 0, down, under.height),
  ];
  if (columns[0] >= columns[1] || rows[0] >= rows[1]) return null;
  return { columns, rows };
}

/**
 * `under`'s pixels with those `box` covers made clear: what shows past the
 * field's own picture and nowhere else. Null when the box covers all of it.
 */
export function cutAway(
  under: Picture,
  box: Pick<PictureBox, "west" | "east" | "north" | "south">,
): Uint8ClampedArray | null {
  const covered = coveredBy(under, box);
  const pixels = new Uint8ClampedArray(under.pixels);
  if (!covered) return pixels;
  const { columns, rows } = covered;
  if (
    columns[0] === 0 &&
    columns[1] === under.width &&
    rows[0] === 0 &&
    rows[1] === under.height
  )
    return null;
  for (let row = rows[0]; row < rows[1]; row++)
    for (let col = columns[0]; col < columns[1]; col++)
      pixels[(row * under.width + col) * 4 + 3] = 0;
  return pixels;
}

export interface UnderlayOptions {
  /** The image source and layer's id. */
  id: string;
  /** The field's own layer, which the kept picture lies just under. */
  over: string;
  /**
   * Paint the kept box again for the frame shown now, with the mask it was
   * painted with: its pixels and what they show, or null with no frame.
   */
  redraw: (box: Picture) => { frame: string; pixels: Uint8ClampedArray } | null;
  /**
   * Put the kept picture back just under the field's whenever it is shown:
   * for a field whose layer is moved about after it is added (imageLayer.ts
   * keeps the waves under the ink). The wash's is left where it was added,
   * under the focus bands WindMap.tsx moves to just under the wash.
   */
  follow?: boolean;
  /** Told whenever the kept picture is shown or hidden: for the page's own tests. */
  mark?: (shown: Picture | null) => void;
}

export interface Underlay {
  /** The field's own picture has just been painted: keep or cut the wider one. */
  painted(picture: Picture): void;
  /** The field is not drawn: hide the kept picture, still kept. */
  hide(): void;
  /** For tests: the kept picture's frame and box, or null. */
  readonly kept: Picture | null;
  /** Whether the kept picture is on the map. */
  readonly shown: boolean;
  destroy(): void;
}

export function createUnderlay(
  map: MapLibreMap,
  options: UnderlayOptions,
): Underlay {
  const { id, over } = options;
  let kept: Picture | null = null;
  /** The field's own picture, the last painted. */
  let top: Picture | null = null;
  let shown = false;
  let timer = 0;
  let canvas: HTMLCanvasElement | null = null;

  const hide = () => {
    window.clearTimeout(timer);
    timer = 0;
    shown = false;
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
    options.mark?.(null);
  };

  const show = (picture: Picture, pixels: Uint8ClampedArray) => {
    canvas ??= document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext("2d")!;
    const data = context.createImageData(picture.width, picture.height);
    data.data.set(pixels);
    context.putImageData(data, 0, 0);
    const url = canvas.toDataURL();
    const coordinates: [
      [number, number],
      [number, number],
      [number, number],
      [number, number],
    ] = [
      [picture.west, picture.north],
      [picture.east, picture.north],
      [picture.east, picture.south],
      [picture.west, picture.south],
    ];
    const source = map.getSource(id) as ImageSource | undefined;
    if (source) source.updateImage({ url, coordinates });
    else map.addSource(id, { type: "image", url, coordinates });
    if (!map.getLayer(id))
      map.addLayer(
        {
          id,
          type: "raster",
          source: id,
          paint: {
            "raster-opacity": 1,
            "raster-fade-duration": 0,
            "raster-resampling": "linear",
          },
        },
        map.getLayer(over) ? over : undefined,
      );
    else if (options.follow && map.getLayer(over)) {
      const order = map.getLayersOrder();
      if (order[order.indexOf(id) + 1] !== over) map.moveLayer(id, over);
    }
    map.setLayoutProperty(id, "visibility", "visible");
    shown = true;
    options.mark?.(picture);
  };

  /** Show the kept picture, cut away under the field's own, if any of it is left. */
  const cut = () => {
    if (!kept || !top) return hide();
    const pixels = cutAway(kept, top);
    if (pixels) show(kept, pixels);
    else hide();
  };

  const redraw = () => {
    timer = 0;
    if (!kept || !top) return;
    const drawn = options.redraw(kept);
    if (!drawn) return;
    kept = { ...kept, frame: drawn.frame, pixels: drawn.pixels };
    if (kept.frame === top.frame && keepsUnder(kept, top)) cut();
  };

  return {
    painted(picture) {
      top = picture;
      if (!keepsUnder(kept, picture)) {
        kept = picture;
        window.clearTimeout(timer);
        timer = shown
          ? window.setTimeout(() => {
              timer = 0;
              if (kept === picture) hide();
            }, LET_GO_MS)
          : 0;
      } else if (kept.frame === picture.frame) {
        window.clearTimeout(timer);
        timer = 0;
        cut();
      } else {
        hide();
        timer = window.setTimeout(redraw, REDRAW_MS);
      }
    },
    hide,
    get kept() {
      return kept;
    },
    get shown() {
      return shown;
    },
    destroy() {
      window.clearTimeout(timer);
      kept = null;
      top = null;
    },
  };
}
