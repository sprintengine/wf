/**
 * Cut the UK site's icons (public/uk/): the r of its wordmark
 * (ui/wordmarkArt.ts) and the full stop, on the dark ground. Run when they
 * change:
 *
 *   npx tsx scripts/uk-icons.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const GROUND = "#0c0c0e";
const INK = "#f2f2f4";
const ACCENT = "#ff5aae";
const root = new URL("../", import.meta.url);

/** The r from its own left edge, and how far its arm reaches. */
const R =
  "M20.7-44.5L21.1-30.8V-5.8Q21.1-4.8 21.6-4.2Q22.1-3.6 23.1-3.4L27.7-2.7Q28.5-2.6 28.9-2.2Q29.2-1.9 29.2-1.3Q29.2-0.7 28.8-0.3Q28.3 0 27.5 0H4.7Q3.8 0 3.4-0.4Q2.9-0.7 2.9-1.3Q2.9-1.8 3.3-2.1Q3.6-2.4 4.2-2.6L6.5-3.1Q7.3-3.3 7.7-3.9Q8-4.5 8-5.5V-37.9Q8-38.7 7.8-39.1Q7.5-39.5 6.9-39.6L3.9-39.7Q3.3-39.8 3-40.1Q2.8-40.4 2.8-40.8Q2.8-41.4 3.1-41.7Q3.4-42 4.3-42.3L15.7-45.7Q17.3-46.2 18-46.4Q18.7-46.6 19.1-46.6Q19.9-46.6 20.2-46.1Q20.6-45.6 20.7-44.5ZM19.9-25.8Q19.9-32.8 21.9-37.4Q23.9-42.1 26.4-44.4Q28.9-46.9 31-46.5Q32.3-45.4 33.8-44Q36.1-43 38.8-42.3Q41.6-41.8 44.5-42Q49.6-42.5 53.3-44.3Q56.9-46.3 59.1-49.4Q59.6-49.9 60-50.2Q60.5-50.5 60.9-50.4Q61.1-50.2 61.2-49.9Q61.2-49.5 60.9-48.5Q57.9-39.6 52.7-34.9Q47.5-30.4 39.9-29.8Q35.6-29.6 32.6-31.4Q25.6-34.2 23.4-32.2Q21.4-30.2 21.1-25.8Z";
const R_END = 61.2;

const letters = `<path fill="url(#f)" d="${R}"/>
  <circle cx="50.2" cy="-7.6" r="8.6" fill="${ACCENT}"/>`;

/** The r and its full stop, `wide` of a 64-unit square. */
function icon(wide: number, radius: number): string {
  const [left, top, bottom] = [2.8, -50.1, 1];
  const k = wide / (R_END - left);
  const x = 32 - (k * (left + R_END)) / 2;
  const y = 32 - (k * (top + bottom)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
    <defs><linearGradient id="f" gradientUnits="userSpaceOnUse" x1="0" x2="${R_END}">
      <stop offset="0.35" stop-color="${INK}"/>
      <stop offset="0.6" stop-color="${INK}" stop-opacity="0.68"/>
      <stop offset="0.93" stop-color="${ACCENT}"/>
    </linearGradient></defs>
    <rect width="64" height="64" rx="${radius}" fill="${GROUND}"/>
    <g transform="translate(${x} ${y}) scale(${k})">${letters}</g>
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

await browser.close();
