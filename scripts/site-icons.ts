/**
 * Cut each site's icons from its drawing in scripts/site-icons/: the letter
 * with the wave and its spray inside it, and the magenta dot. wingfoil.ie's is
 * its w (public/), wingfoiler's its last r (public/uk/). Run when one changes:
 *
 *   npx tsx scripts/site-icons.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const GROUND = "#0c0c0e";
const root = new URL("../", import.meta.url);

const browser = await chromium.launch();
const page = await browser.newPage();
async function shoot(body: string, size: number) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${body}`,
  );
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

for (const [name, folder] of [
  ["wingfoil-ie", "public/"],
  ["wingfoiler", "public/uk/"],
]) {
  mkdirSync(new URL(folder, root), { recursive: true });
  const art = readFileSync(
    new URL(`scripts/site-icons/${name}.svg`, root),
    "utf8",
  );
  const tab = `<style>svg{border-radius:22%}</style>${art}`;
  const small = [];
  for (const size of [16, 32, 48])
    small.push({ size, png: await shoot(tab, size) });
  write(`${folder}favicon.ico`, ico(small));
  for (const size of [192, 512])
    write(`${folder}icon-${size}.png`, await shoot(tab, size));
  // Square, for a phone to round, and inside the middle 80 % its masks keep.
  write(`${folder}apple-touch-icon.png`, await shoot(art, 180));
  write(
    `${folder}icon-maskable-512.png`,
    await shoot(
      `<style>body{background:${GROUND}}svg{transform:scale(0.8)}</style>${art}`,
      512,
    ),
  );
}
await browser.close();
