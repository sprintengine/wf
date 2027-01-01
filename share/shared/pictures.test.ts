import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Canvas, drawable, outline, textWidth } from "./canvas";
import {
  INK,
  PICTURE,
  drawAward,
  drawDay,
  drawEvent,
  drawSession,
  drawWeek,
  drawWords,
  panelBounds,
  wrapped,
} from "./pictures";

/** A PNG of ours, read back: its size, its colours and its pixels. */
function readPng(png: Uint8Array) {
  const bytes = Buffer.from(png);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  const parts = new Map<string, Buffer>();
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    parts.set(
      bytes.subarray(at + 4, at + 8).toString(),
      bytes.subarray(at + 8, at + 8 + length),
    );
    at += length + 12;
  }
  const width = parts.get("IHDR")!.readUInt32BE(0);
  const height = parts.get("IHDR")!.readUInt32BE(4);
  const rows = inflateSync(parts.get("IDAT")!);
  const colours = parts.get("PLTE")!;
  return {
    width,
    height,
    at: (x: number, y: number) => {
      const i = rows[y * (width + 1) + 1 + x] * 3;
      return `#${colours.subarray(i, i + 3).toString("hex")}`;
    },
  };
}

describe("the canvas", () => {
  it("fills a shape, softens its edge, and leaves a hole", async () => {
    const c = new Canvas(20, 20, "#000000");
    const square = (a: number, b: number) =>
      [
        [a, a],
        [b, a],
        [b, b],
        [a, b],
      ] as const;
    c.fill([square(2.5, 18), [...square(6, 12)].reverse()], "#ffffff");
    const png = readPng(await c.png());
    expect(png.at(4, 4)).toBe("#ffffff");
    expect(png.at(8, 8)).toBe("#000000");
    expect(png.at(2, 10)).toBe("#808080");
    expect(png.at(19, 19)).toBe("#000000");
  });

  it("keeps a colour true however many soft edges are drawn first", async () => {
    const c = new Canvas(400, 10, "#000000");
    for (let i = 0; i < 40; i++)
      c.path("M0 0L9 0L4 9", i * 9, 0, 1, [i * 6, 255 - i * 6, 90], 0.5);
    c.box(380, 0, 20, 10, 0, "#ff5aae");
    expect(readPng(await c.png()).at(390, 5)).toBe("#ff5aae");
  });

  it("draws what is off its edge without failing", () => {
    const c = new Canvas(10, 10, "#000000");
    c.box(-20, -20, 60, 60, 4, "#ffffff");
    expect(c.pixels[55]).toBe(1);
    c.box(50, 50, 10, 10, 4, "#ffffff");
  });

  it("reads curves to their end", () => {
    const [run] = outline("M0 0Q10 0 10 10C10 20 0 20 0 10");
    expect(run.at(-1)).toEqual([0, 10]);
  });

  it("sets letters closer where the face does", () => {
    expect(textWidth("medium", 100, "To")).toBeLessThan(
      textWidth("medium", 100, "T") + textWidth("medium", 100, "o"),
    );
  });

  it("leaves out what no letter is there for", () => {
    expect(drawable("Sunday   foil 🪁 at Trá Lí")).toBe(
      "Sunday foil at Trá Lí",
    );
  });
});

describe("the pictures", () => {
  it("are in the site's own dark colours", () => {
    const theme = readFileSync("ui/theme.css", "utf8");
    const dark = theme.slice(theme.indexOf('[data-theme="dark"]'));
    for (const [name, colour] of Object.entries(INK))
      expect(dark, name).toContain(`--color-${name}: ${colour};`);
  });

  it("are the size a chat asks for, whatever is in them", async () => {
    const day = {
      name: "North Bull Island — Sutton end",
      day: "Wednesday 30 September",
      hours: [{ hour: 12, kn: 44, gust: 61 }],
      lo: 32,
      hi: 44,
      gust: 61,
      from: { degrees: 200, name: "SSW" },
      stars: null,
    };
    for (const canvas of [
      drawDay(day),
      drawDay({ ...day, hours: [], from: null, gust: null }),
      drawWeek({ name: "Keel", county: null, days: [] }),
      drawWords({ over: "", title: "🪁", lines: [] }),
      drawEvent({
        over: "",
        title: "lessons at the beach ".repeat(9).trim(),
        lines: ["", ""],
        wind: { ...day, during: [11, 14] },
      }),
      drawSession({ name: "Keel", day: "", figures: [], lines: [] }),
      drawAward({
        board: "jibes",
        period: "2027",
        title: "Most jibes",
        when: "2027",
        name: "a nickname as long as they come ".repeat(3),
        figure: ["12,345", ""],
      }),
    ])
      expect(readPng(await canvas.png())).toMatchObject(PICTURE);
  });

  it("put an activity on the water it was on", async () => {
    const lines = [
      {
        band: 2,
        points: [
          [-6.12, 53.35],
          [-6.11, 53.34],
        ] as const,
      },
    ];
    const [west, south, east, north] = panelBounds(lines)!;
    // The panel shows all of the ride, with room round it.
    expect(west).toBeLessThan(-6.12);
    expect(east).toBeGreaterThan(-6.11);
    expect(south).toBeLessThan(53.34);
    expect(north).toBeGreaterThan(53.35);
    const ring = [
      [west, south],
      [west, north],
      [east, north],
      [east, south],
    ] as const;
    const session = { name: "Keel", day: "", figures: [], lines };
    const corner = (canvas: Canvas) => canvas.pixels[PICTURE.width * 20 - 20];
    const dry = drawSession(session);
    const wet = drawSession({
      ...session,
      water: [{ sea: true, rings: [ring], coast: [] }],
    });
    const land = drawSession({ ...session, water: [] });
    expect(corner(wet)).not.toBe(corner(land));
    expect(readPng(await wet.png())).toMatchObject(PICTURE);
    expect(readPng(await dry.png())).toMatchObject(PICTURE);
  });

  it("cut a long title at a word", () => {
    const lines = wrapped(
      "semibold",
      84,
      "lessons at the beach ".repeat(9).trim(),
      1072,
      2,
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/[a-z]…$/);
    for (const line of lines)
      expect(textWidth("semibold", 84, line)).toBeLessThanOrEqual(1072);
  });
});
