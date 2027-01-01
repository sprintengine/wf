/**
 * A small canvas for the share pictures: filled outlines on one ground, and
 * the PNG of them. The Pages worker that sends the pictures (share/api) has no
 * canvas of its own and little time to answer in, so this draws only what they
 * need: 256 colours at most, and nothing that is not a filled shape.
 */
import { FACES, type Face } from "./letters.generated.js";

/** "#rrggbb", or its three parts. */
export type Colour = string | readonly [number, number, number];
export type FaceName = keyof typeof FACES;
type Point = readonly [number, number];

/** How many steps an edge is softened in. */
const STEPS = 16;
/** Colours an edge may add: the rest of the 256 are kept for whole shapes. */
const EDGES = 208;

const rgb = (colour: Colour): readonly [number, number, number] => {
  if (typeof colour !== "string") return colour;
  const n = parseInt(colour.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** A curve as straight lines short enough not to show. */
const curved = (length: number) => Math.min(16, 2 + Math.floor(length / 7));

/** An SVG path of M, L, Q, C and Z (each with both its figures), as closed runs of points. */
export function outline(
  path: string,
  x = 0,
  y = 0,
  scale = 1,
): (readonly Point[])[] {
  const shapes: Point[][] = [];
  let run: Point[] = [];
  for (const [, letter, rest] of path.matchAll(/([MLQC])([^MLQCZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    const p: Point[] = [];
    for (let i = 0; i + 1 < n.length; i += 2)
      p.push([x + n[i] * scale, y + n[i + 1] * scale]);
    if (letter === "M") {
      shapes.push((run = [p[0]]));
      run.push(...p.slice(1));
    } else if (letter === "L") run.push(...p);
    else {
      const size = letter === "Q" ? 2 : 3;
      for (let i = 0; i + size <= p.length; i += size) {
        const a = run[run.length - 1];
        const [b, c, d] = [p[i], p[i + 1], p[i + 2]];
        const end = size === 2 ? c : d;
        const steps = curved(Math.hypot(end[0] - a[0], end[1] - a[1]));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const u = 1 - t;
          const at = (k: 0 | 1) =>
            size === 2
              ? u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]
              : u * u * u * a[k] +
                3 * u * u * t * b[k] +
                3 * u * t * t * c[k] +
                t * t * t * d[k];
          run.push([at(0), at(1)]);
        }
      }
    }
  }
  return shapes;
}

const kernOf = (face: Face, a: string, b: string) => {
  const row = ` ${face.kerns[a] ?? ""}`;
  const at = row.indexOf(` ${b}`);
  return at < 0 || b === " " ? 0 : parseInt(row.slice(at + 2), 10);
};

/** The letters a face has, of a text anybody may have written: an emoji is left out. */
export const drawable = (text: string) =>
  [...text.normalize("NFC")]
    .filter((letter) => letter in FACES.semibold.glyphs)
    .join("")
    .replace(/\s+/g, " ")
    .trim();

export function textWidth(face: FaceName, size: number, text: string): number {
  const from = FACES[face];
  let width = 0;
  let before = "";
  for (const letter of text) {
    const glyph = from.glyphs[letter];
    if (!glyph) continue;
    width += glyph[0] + (before ? kernOf(from, before, letter) : 0);
    before = letter;
  }
  return (width * size) / 1000;
}

export class Canvas {
  readonly pixels: Uint8Array;
  private readonly palette: (readonly [number, number, number])[] = [];
  private readonly known = new Map<number, number>();
  private readonly mixed = new Map<number, number>();

  constructor(
    readonly width: number,
    readonly height: number,
    ground: Colour,
  ) {
    this.pixels = new Uint8Array(width * height);
    this.index(rgb(ground));
  }

  /** Where a colour is in the palette: a new one is added while there is room. */
  private index(c: readonly [number, number, number], room = 256): number {
    const key = (c[0] << 16) | (c[1] << 8) | c[2];
    const had = this.known.get(key);
    if (had !== undefined) return had;
    let at = this.palette.length;
    if (at < room) this.palette.push(c);
    else {
      let least = Infinity;
      this.palette.forEach((p, i) => {
        const off =
          (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (off < least) [least, at] = [off, i];
      });
      // A whole shape in it later may still have a place of its own.
      if (room < 256) return at;
    }
    this.known.set(key, at);
    return at;
  }

  /** The colour at `under` with `step` sixteenths of `over` on it. */
  private mix(under: number, over: number, step: number): number {
    if (step >= STEPS) return over;
    const key = (under << 16) | (over << 8) | step;
    const had = this.mixed.get(key);
    if (had !== undefined) return had;
    const [a, b] = [this.palette[under], this.palette[over]];
    const part = (k: 0 | 1 | 2) =>
      Math.round(a[k] + ((b[k] - a[k]) * step) / STEPS);
    const at = this.index([part(0), part(1), part(2)], EDGES);
    this.mixed.set(key, at);
    return at;
  }

  /** Fills closed runs of points, with a hole where one runs the other way inside another. */
  fill(shapes: readonly (readonly Point[])[], colour: Colour, alpha = 1): void {
    let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of shapes)
      for (const [x, y] of shape) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > foot) foot = y;
      }
    left = Math.max(0, Math.floor(left));
    top = Math.max(0, Math.floor(top));
    right = Math.min(this.width, Math.ceil(right));
    foot = Math.min(this.height, Math.ceil(foot));
    const [w, h] = [right - left, foot - top];
    if (!(w > 0 && h > 0)) return;
    // Each edge leaves, in every row it crosses, how much of the row to its
    // right it covers; added up along the row, that is the cover of each pixel.
    const cover = new Float32Array((w + 2) * h);
    const edge = (a: Point, b: Point) => {
      if (a[1] === b[1]) return;
      const down = a[1] < b[1] ? 1 : -1;
      const [p, q] = down > 0 ? [a, b] : [b, a];
      const slope = (q[0] - p[0]) / (q[1] - p[1]);
      const from = Math.max(p[1] - top, 0);
      const to = Math.min(q[1] - top, h);
      for (let row = Math.floor(from); row < to; row++) {
        const y0 = Math.max(row, from);
        const y1 = Math.min(row + 1, to);
        if (y1 <= y0) continue;
        const clamp = (x: number) => Math.min(Math.max(x, 0), w);
        const xa = clamp(p[0] - left + (y0 + top - p[1]) * slope);
        const xb = clamp(p[0] - left + (y1 + top - p[1]) * slope);
        const d = (y1 - y0) * down;
        const [x0, x1] = xa < xb ? [xa, xb] : [xb, xa];
        const line = row * (w + 2);
        const first = Math.floor(x0);
        const last = Math.ceil(x1);
        if (last <= first + 1) {
          const middle = (x0 + x1) / 2 - first;
          cover[line + first] += d * (1 - middle);
          cover[line + first + 1] += d * middle;
          continue;
        }
        const per = 1 / (x1 - x0);
        const a0 = 0.5 * per * (1 - (x0 - first)) ** 2;
        const am = 0.5 * per * (x1 - last + 1) ** 2;
        cover[line + first] += d * a0;
        if (last === first + 2) cover[line + first + 1] += d * (1 - a0 - am);
        else {
          const a1 = per * (1.5 - (x0 - first));
          cover[line + first + 1] += d * (a1 - a0);
          for (let x = first + 2; x < last - 1; x++) cover[line + x] += d * per;
          const a2 = a1 + (last - first - 3) * per;
          cover[line + last - 1] += d * (1 - a2 - am);
        }
        cover[line + last] += d * am;
      }
    };
    for (const shape of shapes)
      for (let i = 0; i < shape.length; i++)
        edge(shape[i], shape[(i + 1) % shape.length]);
    const over = this.index(rgb(colour));
    for (let y = 0; y < h; y++) {
      let sum = 0;
      const line = y * (w + 2);
      const out = (y + top) * this.width + left;
      for (let x = 0; x < w; x++) {
        sum += cover[line + x];
        const step = Math.round(Math.min(Math.abs(sum), 1) * alpha * STEPS);
        if (step)
          this.pixels[out + x] = this.mix(this.pixels[out + x], over, step);
      }
    }
  }

  path(
    path: string,
    x: number,
    y: number,
    scale: number,
    colour: Colour,
    alpha = 1,
  ) {
    this.fill(outline(path, x, y, scale), colour, alpha);
  }

  /** A box with round corners: `corners` is top left, top right, foot right, foot left. */
  box(
    x: number,
    y: number,
    w: number,
    h: number,
    corners: number | readonly [number, number, number, number],
    colour: Colour,
    alpha = 1,
  ) {
    const most = Math.min(w, h) / 2;
    const [a, b, c, d] = (
      typeof corners === "number" ? Array(4).fill(corners) : [...corners]
    ).map((r: number) => Math.min(r, most));
    const k = 0.4477;
    this.path(
      `M${x + a} ${y}L${x + w - b} ${y}C${x + w - b * k} ${y} ${x + w} ${y + b * k} ${x + w} ${y + b}` +
        `L${x + w} ${y + h - c}C${x + w} ${y + h - c * k} ${x + w - c * k} ${y + h} ${x + w - c} ${y + h}` +
        `L${x + d} ${y + h}C${x + d * k} ${y + h} ${x} ${y + h - d * k} ${x} ${y + h - d}` +
        `L${x} ${y + a}C${x} ${y + a * k} ${x + a * k} ${y} ${x + a} ${y}`,
      0,
      0,
      1,
      colour,
      alpha,
    );
  }

  /** What `draw` does, kept only inside a circle. Its edge is hard: a ring covers it. */
  within(x: number, y: number, r: number, draw: () => void) {
    const before = this.pixels.slice();
    draw();
    for (let row = 0, i = 0; row < this.height; row++)
      for (let column = 0; column < this.width; column++, i++)
        if ((column + 0.5 - x) ** 2 + (row + 0.5 - y) ** 2 > r * r)
          this.pixels[i] = before[i];
  }

  /** A line through points, round at its joins and its ends. */
  stroke(points: readonly Point[], width: number, colour: Colour) {
    const r = width / 2;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const round = (middle: Point, from: number): Point[] =>
        [0, 1, 2, 3, 4].map((k) => {
          const turn = from + (k * Math.PI) / 4;
          return [
            middle[0] + r * Math.cos(turn),
            middle[1] + r * Math.sin(turn),
          ];
        });
      this.fill(
        [[...round(b, along - Math.PI / 2), ...round(a, along + Math.PI / 2)]],
        colour,
      );
    }
  }

  /** A text on its baseline at `y`, from `x`, or up to it. Answers where it ends. */
  text(
    text: string,
    x: number,
    y: number,
    size: number,
    face: FaceName,
    colour: Colour,
    align: "left" | "right" | "middle" = "left",
  ): number {
    const from = FACES[face];
    const wide = textWidth(face, size, text);
    let at = x - (align === "right" ? wide : align === "middle" ? wide / 2 : 0);
    let before = "";
    for (const letter of text) {
      const glyph = from.glyphs[letter];
      if (!glyph) continue;
      if (before) at += (kernOf(from, before, letter) * size) / 1000;
      if (glyph[1]) this.path(glyph[1], at, y, size / 1000, colour);
      at += (glyph[0] * size) / 1000;
      before = letter;
    }
    return at;
  }

  async png(): Promise<Uint8Array<ArrayBuffer>> {
    const { width, height, pixels, palette } = this;
    const rows = new Uint8Array((width + 1) * height);
    for (let y = 0; y < height; y++)
      rows.set(
        pixels.subarray(y * width, (y + 1) * width),
        y * (width + 1) + 1,
      );
    const packed = new Uint8Array(
      await new Response(
        new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate")),
      ).arrayBuffer(),
    );
    const head = new Uint8Array(13);
    const view = new DataView(head.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    head.set([8, 3, 0, 0, 0], 8);
    const parts = [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", head),
      chunk("PLTE", new Uint8Array(palette.flat())),
      chunk("IDAT", packed),
      chunk("IEND", new Uint8Array()),
    ];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const part of parts) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}

const CRC = /* @__PURE__ */ Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function chunk(name: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
  out.set(data, 8);
  let crc = ~0;
  for (let i = 4; i < data.length + 8; i++)
    crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc);
  return out;
}
