/**
 * Cut the UK site's icons (public/uk/) and its share picture
 * (public/og-uk.png, 1200×630) from wingfoiler's drawn wordmark
 * (ui/wingfoilerMark.ts). Run when the mark or the words change:
 *
 *   npx tsx scripts/uk-brand.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import {
  FADED,
  R,
  R_AT,
  R_END,
  R_GREY,
  R_TIP,
  STOP,
  WORD,
  WORD_END,
} from "../ui/wingfoilerMark.ts";

const GROUND = "#0c0c0e";
const INK = "#f2f2f4";
const GREY = "#8f8f99";
const ACCENT = "#ff5aae";
const root = new URL("../", import.meta.url);

/** The fade along the mark, whose r starts at `at`. */
const fade = (at: number, from: number) =>
  `<linearGradient id="f" gradientUnits="userSpaceOnUse" x1="0" x2="${at + R_END}">
    <stop offset="${from}" stop-color="${INK}"/>
    <stop offset="${(at + R_GREY * (at ? 1 : 0.8)) / (at + R_END)}" stop-color="${INK}" stop-opacity="${FADED}"/>
    <stop offset="${(at + R_TIP) / (at + R_END)}" stop-color="${ACCENT}"/>
  </linearGradient>`;
const letters = (at: number) =>
  `<path fill="url(#f)" d="${at ? WORD : R}"/>
  <circle cx="${at + STOP.x}" cy="${STOP.y}" r="${STOP.r}" fill="${ACCENT}"/>`;

/** The r and its full stop, `wide` of a 64-unit square. */
function icon(wide: number, radius: number): string {
  const [left, top, bottom] = [2.8, -50.1, 1];
  const k = wide / (R_END - left);
  const x = 32 - (k * (left + R_END)) / 2;
  const y = 32 - (k * (top + bottom)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
    <defs>${fade(0, 0.35)}</defs>
    <rect width="64" height="64" rx="${radius}" fill="${GROUND}"/>
    <g transform="translate(${x} ${y}) scale(${k})">${letters(0)}</g>
  </svg>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
async function shoot(body: string, width: number, height = width) {
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<style>body{margin:0}svg{display:block}</style>${body}`,
  );
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ omitBackground: true });
}
const write = (path: string, data: Buffer) => {
  writeFileSync(new URL(path, root), data);
  console.log(`${path}: ${data.length} bytes`);
};

/** An .ico of PNGs, which every browser that asks for one reads. */
function ico(images: { size: number; png: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    head[entry] = size;
    head[entry + 1] = size;
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(png.length, entry + 8);
    head.writeUInt32LE(at, entry + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map(({ png }) => png)]);
}

mkdirSync(new URL("public/uk/", root), { recursive: true });
const tab = icon(48, 14);
const small = [];
for (const size of [16, 32, 48])
  small.push({ size, png: await shoot(tab, size) });
write("public/uk/favicon.ico", ico(small));
for (const size of [192, 512])
  write(`public/uk/icon-${size}.png`, await shoot(tab, size));
// Square, for a phone to round, and inside the middle 80 % its masks keep.
write("public/uk/apple-touch-icon.png", await shoot(icon(42, 0), 180));
write("public/uk/icon-maskable-512.png", await shoot(icon(36, 0), 512));

const inter = readFileSync(
  new URL(
    "node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2",
    root,
  ),
).toString("base64");
const [across, x] = [860, 170];
write(
  "public/og-uk.png",
  await shoot(
    `<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${inter});font-weight:100 900}</style>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
      <defs>${fade(R_AT, 0.08)}</defs>
      <rect width="1200" height="630" fill="${GROUND}"/>
      <g transform="translate(${x} 330) scale(${across / WORD_END})">${letters(R_AT)}</g>
      <text x="${x + 4}" y="462" fill="${GREY}" font-family="Inter" font-size="40" font-weight="500">Wing foil forecast, UK and Ireland</text>
    </svg>`,
    1200,
    630,
  ),
);
await browser.close();
