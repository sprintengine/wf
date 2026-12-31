/** Small videos for tests: a file's index and a picture's worth of nothing. */
const bytes = (...parts: (string | number[] | Uint8Array)[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === "string"
        ? [...part].map((c) => c.charCodeAt(0))
        : [...part],
    ),
  );
const u32 = (...values: number[]) =>
  values.flatMap((v) => [24, 16, 8, 0].map((shift) => (v >>> shift) & 255));
const box = (type: string, ...parts: Parameters<typeof bytes>) => {
  const inside = bytes(...parts);
  return bytes(u32(inside.length + 8), type, inside);
};

export interface Movie {
  /** ISO, or the never-set clock's 1904. */
  made?: string;
  seconds?: number;
  frames?: number;
  /** Turned a quarter clockwise, as a phone held upright writes it. */
  upright?: boolean;
  /** A recorder's notes, by name. */
  notes?: Record<string, string>;
  /** Android's place, ISO 6709. */
  place?: string;
  /** The index before the pictures, or after them. */
  first?: boolean;
}

export function movie({
  made,
  seconds = 10,
  frames = 300,
  upright = false,
  notes = {},
  place,
  first = false,
}: Movie = {}): Uint8Array<ArrayBuffer> {
  const time = made ? Date.parse(made) / 1000 + 2082844800 : 0;
  const header = [0, 0, 0, 0, ...u32(time, time, 1000, seconds * 1000)];
  const one = 0x10000;
  const matrix = upright
    ? u32(0, one, 0, -one, 0, 0, 0, 0, 0x40000000)
    : u32(one, 0, 0, 0, one, 0, 0, 0, 0x40000000);
  const names = Object.keys(notes);
  const index = box(
    "moov",
    box("mvhd", header, new Uint8Array(80)),
    box(
      "trak",
      box("tkhd", new Uint8Array(40), matrix, u32(1920 * one, 1080 * one)),
      box(
        "mdia",
        box("mdhd", header, [0, 0, 0, 0]),
        box("hdlr", u32(0, 0), "vide", new Uint8Array(13)),
        box("minf", box("stbl", box("stts", u32(0, 1, frames, 33)))),
      ),
    ),
    names.length
      ? box(
          "meta",
          box("hdlr", u32(0, 0), "mdta", new Uint8Array(13)),
          box(
            "keys",
            u32(0, names.length),
            ...names.map((name) => box("mdta", name)),
          ),
          box(
            "ilst",
            ...names.map((name, i) =>
              box(
                String.fromCharCode(0, 0, 0, i + 1),
                box("data", u32(1, 0), notes[name]),
              ),
            ),
          ),
        )
      : [],
    place
      ? box("udta", box("\u00a9xyz", [0, place.length, 0x15, 0xc7], place))
      : [],
  );
  const pictures = box("mdat", new Uint8Array(1000));
  return bytes(
    box("ftyp", "mp42", u32(0), "isommp42"),
    first ? index : pictures,
    first ? pictures : index,
  );
}
