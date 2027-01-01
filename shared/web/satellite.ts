/**
 * A satellite picture of each riding place, for the top of its page: cut from
 * the map's own Sentinel-2 composites at high and at low tide
 * (scripts/satellite/spots.py), one WebP a place and tide, north up and
 * centred on the place, published beside the map's archives under a
 * content-versioned folder on the data host (publish.py --spots).
 *
 * The site ships the list of what is pictured (public/satellite/spots.json,
 * written by publish.py); the page reads it, and only then the one picture,
 * as an image the browser loads lazily. Until a set is published there is no
 * list, and the page draws no picture and leaves no gap.
 */
import { forecastUrl } from "../../force5/src/urls";
import { FEATURES } from "./features";

/** Where the list is served from, under the site's BASE_URL. */
export const SPOT_PICTURES_PATH = "satellite/spots.json";
/**
 * Britain's own list, read beside it once Britain's places are on the site:
 * a set of its own, cut straight from Sentinel-2 (scripts/satellite/spot_looks.py).
 */
export const BRITISH_PICTURES_PATH = "satellite/spots-gb.json";

export type PictureTide = "high" | "low";

export interface SpotPictureEntry {
  id: string;
  /** The point the picture is centred on. */
  lonLat: [number, number];
  high: string;
  low: string;
}

export interface SpotPictures {
  schemaVersion: 1;
  kind: "satellite-spots";
  /** The set's folder on the data host, e.g. "satellite/v0123456789ab/". */
  base: string;
  /** The pictures' scale, as a 256-pixel tile's zoom. */
  zoom: number;
  width: number;
  height: number;
  attribution: string;
  /** Cut with scripts/satellite/spots.py's enhance(); absent on older sets. */
  enhanced?: boolean;
  spots: SpotPictureEntry[];
  /** Britain's list, with a folder and a credit of its own. */
  britain?: SpotPictures;
}

const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

const pictureName = (v: unknown) =>
  typeof v === "string" && /^[a-z0-9-]+\.webp$/.test(v);

/** The list as the site serves it, or null for anything else. */
export function parseSpotPictures(json: unknown): SpotPictures | null {
  const m = json as SpotPictures;
  const ok =
    !!m &&
    m.schemaVersion === 1 &&
    m.kind === "satellite-spots" &&
    typeof m.base === "string" &&
    /^satellite\/v[0-9a-f]+\/$/.test(m.base) &&
    finite(m.zoom) &&
    Number.isInteger(m.width) &&
    m.width > 0 &&
    Number.isInteger(m.height) &&
    m.height > 0 &&
    typeof m.attribution === "string" &&
    Array.isArray(m.spots) &&
    m.spots.every(
      (s) =>
        !!s &&
        typeof s.id === "string" &&
        Array.isArray(s.lonLat) &&
        s.lonLat.length === 2 &&
        s.lonLat.every(finite) &&
        pictureName(s.high) &&
        pictureName(s.low),
    );
  return ok ? m : null;
}

let shared: Promise<SpotPictures | null> | null = null;
let read: SpotPictures | null = null;

/** The list where it is read already, so that a page draws with it at once. */
export const spotPicturesRead = () => read;

/**
 * The list, read once a page. A host with no list (none published yet), one
 * that answers with something else (Pages' fallback page) or no network all
 * come to null: no picture.
 */
export function loadSpotPictures(
  load: typeof fetch = (input, init) => fetch(input, init),
  britain = FEATURES.britain,
): Promise<SpotPictures | null> {
  const list = (path: string) =>
    load(`${import.meta.env.BASE_URL}${path}`)
      .then((response) => (response.ok ? response.json() : null))
      .then(parseSpotPictures)
      .catch(() => null);
  return (shared ??= Promise.all([
    list(SPOT_PICTURES_PATH),
    britain ? list(BRITISH_PICTURES_PATH) : null,
  ]).then(
    ([own, british]) =>
      (read = own && british ? { ...own, britain: british } : (own ?? british)),
  ));
}

/** Forget the list read, for a test. */
export function resetSpotPictures() {
  shared = null;
  read = null;
}

/** A point's pixel in Web Mercator at a 256-pixel tile's zoom. */
export function worldPixel(lon: number, lat: number, zoom: number) {
  const size = 256 * 2 ** zoom;
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  };
}

/** Metres a pixel of the picture covers on the ground, at its latitude. */
export function metresPerPixel(lat: number, zoom: number) {
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** zoom);
}

export interface SpotPicture {
  urls: Record<PictureTide, string>;
  width: number;
  height: number;
  /** Where the place is in the picture, as fractions of its width and height. */
  at: { x: number; y: number };
  metresPerPixel: number;
  attribution: string;
  /**
   * Cut clearer already. An older set's hazy pictures are lifted on the page
   * instead (`lift`: a little contrast and colour, as the mock-ups chose).
   */
  enhanced: boolean;
}

/** The classes that lift a hazy picture, or none for one cut clearer. */
export const lift = (picture: { enhanced: boolean }) =>
  picture.enhanced ? "" : "contrast-115 saturate-120";

/**
 * The place's picture, with where the place is in it: at its centre, unless
 * the place has been moved since the picture was cut. A place moved so far
 * that it would sit near the picture's edge, or out of it, has no picture
 * until the set is cut again.
 */
export function spotPicture(
  pictures: SpotPictures,
  spot: { id: string; lat: number; lon: number },
): SpotPicture | null {
  const entry = pictures.spots.find((s) => s.id === spot.id);
  if (!entry)
    return pictures.britain ? spotPicture(pictures.britain, spot) : null;
  const centre = worldPixel(entry.lonLat[0], entry.lonLat[1], pictures.zoom);
  const here = worldPixel(spot.lon, spot.lat, pictures.zoom);
  const x = 0.5 + (here.x - centre.x) / pictures.width;
  const y = 0.5 + (here.y - centre.y) / pictures.height;
  if (x < 0.15 || x > 0.85 || y < 0.15 || y > 0.85) return null;
  const url = (name: string) => forecastUrl(`${pictures.base}${name}`);
  return {
    urls: { high: url(entry.high), low: url(entry.low) },
    width: pictures.width,
    height: pictures.height,
    at: { x, y },
    metresPerPixel: metresPerPixel(spot.lat, pictures.zoom),
    attribution: pictures.attribution,
    enhanced: pictures.enhanced === true,
  };
}

/**
 * The picture as a frame of `width` x `height` screen pixels shows it, covered
 * (CSS `object-fit: cover`), with the place as near the frame's middle as the
 * picture's edges allow: where the place is, in screen pixels from the frame's
 * corner, the metres a screen pixel is, and the `object-position` that puts it
 * there. A phone's frame is taller than the picture, so its sides are cut off.
 */
export function inFrame(picture: SpotPicture, width: number, height: number) {
  const k = Math.max(width / picture.width, height / picture.height);
  const along = (frame: number, drawn: number, at: number) => {
    const start = Math.min(0, Math.max(frame - drawn, frame / 2 - at * drawn));
    return { start, place: start + at * drawn };
  };
  const x = along(width, picture.width * k, picture.at.x);
  const y = along(height, picture.height * k, picture.at.y);
  return {
    x: x.place,
    y: y.place,
    metresPerScreenPixel: picture.metresPerPixel / k,
    position: `${x.start}px ${y.start}px`,
  };
}

/** Room outside the rim for the compass's ticks, the needle's tip and OFFSHORE. */
const LOUPE_ROOM = 34;

/**
 * The picture as a frame of `width` x `height` screen pixels shows it under
 * the loupe: drawn as large as the frame needs for the loupe's rim, `metres`
 * from the place, to fill the frame's shorter side with its ticks and words
 * round it, and never smaller than covers the frame. The place is as near the
 * frame's middle as the picture's edges allow. The picture's box in the
 * frame, and the rim's centre and radius in screen pixels, to the picture's
 * own scale, so the distances the rose writes are true.
 */
export function loupeFrame(
  picture: SpotPicture,
  width: number,
  height: number,
  metres: number,
) {
  const rim = metres / picture.metresPerPixel;
  const room = Math.max(1, Math.min(width, height) / 2 - LOUPE_ROOM);
  const k = Math.max(
    room / rim,
    width / picture.width,
    height / picture.height,
  );
  const w = picture.width * k;
  const h = picture.height * k;
  const sx = picture.at.x * w;
  const sy = picture.at.y * h;
  const left = Math.min(0, Math.max(width - w, width / 2 - sx));
  const top = Math.min(0, Math.max(height - h, height / 2 - sy));
  return {
    image: { left, top, width: w, height: h },
    cx: left + sx,
    cy: top + sy,
    r: rim * k,
  };
}
