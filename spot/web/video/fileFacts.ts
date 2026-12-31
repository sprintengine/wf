/**
 * What a video file says of itself: when and where it was filmed, and how the
 * camera was set (ISO 14496-12, and Apple's and Android's own notes in it).
 * Read in the browser from the file's index alone, so the rider sees it before
 * anything is sent. Whatever a file does not say is null: a phone's browser
 * often takes the position out of a video before it hands it over.
 */
import type { VideoFacts } from "../../../videos/shared/types";

export const NO_FACTS: VideoFacts = {
  takenAt: null,
  offsetMinutes: null,
  takenFrom: null,
  lat: null,
  lon: null,
  accuracyM: null,
  facingDeg: null,
  facingFrom: null,
  seconds: null,
  width: null,
  height: null,
  rotation: null,
  fps: null,
  captureFps: null,
  focal35mm: null,
  camera: null,
  zoom: null,
};

/** An index larger than this is no phone's. */
const INDEX_MAX = 64 * 1024 ** 2;
/** Seconds from 1904, which the file counts from, to 1970. */
const EPOCH_1904 = 2082844800;
/** A clock that was never set says 1904 or 1970. */
const EARLIEST = Date.UTC(2005, 0, 1);

interface Box {
  type: string;
  /** Where its content starts and ends. */
  from: number;
  to: number;
}

const kind = (view: DataView, at: number) =>
  String.fromCharCode(
    view.getUint8(at),
    view.getUint8(at + 1),
    view.getUint8(at + 2),
    view.getUint8(at + 3),
  );

function head(view: DataView, at: number, end: number) {
  let size = view.getUint32(at);
  let header = 8;
  if (size === 1) {
    if (at + 16 > view.byteLength) return null;
    size = Number(view.getBigUint64(at + 8));
    header = 16;
  } else if (size === 0) size = end - at;
  return size < header ? null : { type: kind(view, at + 4), size, header };
}

function boxes(view: DataView, from: number, to: number): Box[] {
  const found: Box[] = [];
  for (let at = from; at + 8 <= to;) {
    const box = head(view, at, to);
    if (!box || at + box.size > to) break;
    found.push({ type: box.type, from: at + box.header, to: at + box.size });
    at += box.size;
  }
  return found;
}

/** The file's index (`moov`), which is before the pictures or after them. */
async function indexOf(file: Blob): Promise<DataView | null> {
  for (let at = 0; at + 8 <= file.size;) {
    const view = new DataView(await file.slice(at, at + 16).arrayBuffer());
    const box = head(view, 0, file.size - at);
    if (!box) return null;
    if (box.type === "moov")
      return box.size > INDEX_MAX
        ? null
        : new DataView(
            await file.slice(at + box.header, at + box.size).arrayBuffer(),
          );
    at += box.size;
  }
  return null;
}

const text = (view: DataView, from: number, to: number) =>
  new TextDecoder().decode(
    new Uint8Array(view.buffer, view.byteOffset + from, to - from),
  );

/** A header's time, scale and length: `mvhd` and `mdhd` begin alike. */
function clock(view: DataView, { from }: Box) {
  const long = view.getUint8(from) === 1;
  const made = long
    ? Number(view.getBigUint64(from + 4))
    : view.getUint32(from + 4);
  const at = from + (long ? 20 : 12);
  const scale = view.getUint32(at);
  const length = long
    ? Number(view.getBigUint64(at + 4))
    : view.getUint32(at + 4);
  return {
    made: (made - EPOCH_1904) * 1000,
    seconds: scale ? length / scale : 0,
  };
}

/** The notes a recorder leaves, by name. */
function notes(view: DataView, meta: Box): Map<string, string | number> {
  const out = new Map<string, string | number>();
  // Apple's has no version ahead of its boxes; the standard's has.
  const from = kind(view, meta.from + 4) === "hdlr" ? meta.from : meta.from + 4;
  const inside = boxes(view, from, meta.to);
  const keys = inside.find(({ type }) => type === "keys");
  const list = inside.find(({ type }) => type === "ilst");
  if (!keys || !list) return out;
  const names = boxes(view, keys.from + 8, keys.to).map((key) =>
    text(view, key.from, key.to),
  );
  // Each item's type is the number of its name, from 1.
  for (const item of boxes(view, list.from, list.to)) {
    const name = names[view.getUint32(item.from - 4) - 1];
    const data = boxes(view, item.from, item.to).find(
      ({ type }) => type === "data",
    );
    if (!name || !data) continue;
    const at = data.from + 8;
    const size = data.to - at;
    const type = view.getUint32(data.from) & 0xffffff;
    if (type === 1) out.set(name, text(view, at, data.to));
    else if (type === 23 && size === 4) out.set(name, view.getFloat32(at));
    else if (type === 24 && size === 8) out.set(name, view.getFloat64(at));
    else if (type === 21 || type === 22 || (type > 64 && type < 79)) {
      if (size === 1) out.set(name, view.getUint8(at));
      if (size === 2) out.set(name, view.getUint16(at));
      if (size === 4) out.set(name, view.getUint32(at));
    }
  }
  return out;
}

/** "+53.4695-006.1726+003.2/": a place as ISO 6709 writes it. */
export function placeIn(words: string) {
  const at = /^([+-]\d{2}(?:\.\d+)?)([+-]\d{3}(?:\.\d+)?)/.exec(words);
  if (!at) return null;
  const [lat, lon] = [Number(at[1]), Number(at[2])];
  // Zero, zero is a phone that did not know.
  return Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)
    ? null
    : { lat, lon };
}

/** "2026-12-31T13:30:49+0000": a moment, and its zone. */
export function momentIn(words: string) {
  const at =
    /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?(?:Z|([+-])(\d\d):?(\d\d))$/.exec(
      words,
    );
  if (!at) return null;
  const minutes =
    (at[2] === "-" ? -1 : 1) * (Number(at[3] ?? 0) * 60 + Number(at[4] ?? 0));
  const time = Date.parse(`${at[1]}Z`) - minutes * 60_000;
  return time >= EARLIEST ? { time, minutes: at[3] ? minutes : 0 } : null;
}

const positive = (value: unknown): number | null => {
  const n = Number(value);
  return value !== undefined && Number.isFinite(n) && n > 0 ? n : null;
};

function readIndex(view: DataView): VideoFacts {
  const facts = { ...NO_FACTS };
  const top = boxes(view, 0, view.byteLength);
  const inside = (box: Box | undefined, type: string) =>
    box && boxes(view, box.from, box.to).find((b) => b.type === type);

  const header = top.find(({ type }) => type === "mvhd");
  if (header) {
    const { made, seconds } = clock(view, header);
    if (made >= EARLIEST) {
      facts.takenAt = new Date(made).toISOString();
      facts.takenFrom = "header";
    }
    facts.seconds = positive(seconds);
  }

  const tracks = top.filter(({ type }) => type === "trak");
  const film = tracks.find((track) => {
    const handler = inside(inside(track, "mdia"), "hdlr");
    return handler && kind(view, handler.from + 8) === "vide";
  });
  const shape = inside(film, "tkhd");
  if (shape) {
    const matrix = shape.to - 44;
    const [a, b] = [view.getInt32(matrix), view.getInt32(matrix + 4)];
    facts.rotation =
      (Math.round((Math.atan2(b, a) * 180) / Math.PI / 90) * 90 + 360) % 360;
    facts.width = positive(view.getUint32(shape.to - 8) / 65536);
    facts.height = positive(view.getUint32(shape.to - 4) / 65536);
  }
  const media = inside(film, "mdia");
  const mediaHeader = inside(media, "mdhd");
  const times = inside(inside(inside(media, "minf"), "stbl"), "stts");
  if (mediaHeader && times) {
    let frames = 0;
    const runs = view.getUint32(times.from + 4);
    for (let i = 0; i < runs && times.from + 16 + i * 8 <= times.to; i++)
      frames += view.getUint32(times.from + 8 + i * 8);
    const { seconds } = clock(view, mediaHeader);
    if (seconds > 0)
      facts.fps = positive(Math.round((frames / seconds) * 100) / 100);
  }

  // A camera notes its lens on the film's own track, the rest on the whole.
  const said = new Map<string, string | number>();
  for (const meta of [
    inside(film, "meta"),
    top.find(({ type }) => type === "meta"),
  ])
    if (meta)
      for (const [name, value] of notes(view, meta)) said.set(name, value);
  const word = (name: string) => String(said.get(name) ?? "");
  const APPLE = "com.apple.quicktime";
  const started = momentIn(word(`${APPLE}.creationdate`));
  if (started) {
    facts.takenAt = new Date(started.time).toISOString();
    facts.offsetMinutes = started.minutes;
    facts.takenFrom = "recorder";
  }
  const user = top.find(({ type }) => type === "udta");
  const written = inside(user, "\u00a9xyz");
  const place =
    placeIn(word(`${APPLE}.location.ISO6709`)) ??
    (written ? placeIn(text(view, written.from + 4, written.to)) : null);
  if (place) Object.assign(facts, place);
  facts.accuracyM = positive(said.get(`${APPLE}.location.accuracy.horizontal`));
  const facing = /^\+?(\d+(?:\.\d+)?)(?:\/?([TM]))?/.exec(
    word(`${APPLE}.direction.facing`),
  );
  if (facing) {
    facts.facingDeg = Number(facing[1]) % 360;
    facts.facingFrom =
      facing[2] === "T" ? "true" : facing[2] === "M" ? "magnetic" : null;
  }
  facts.captureFps = positive(said.get("com.android.capture.fps"));
  facts.focal35mm = positive(
    said.get(`${APPLE}.camera.focal_length.35mm_equivalent`),
  );
  return facts;
}

/** A file this cannot read is still a video: it only says nothing. */
export async function readVideo(file: Blob): Promise<VideoFacts> {
  try {
    const index = await indexOf(file);
    return index ? readIndex(index) : NO_FACTS;
  } catch {
    return NO_FACTS;
  }
}
