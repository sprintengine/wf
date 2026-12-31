/**
 * Draw the pictures in the site's emails (site/api/mail.ts) into
 * public/email/: the sea at dusk under the wordmark, and the welcome's three
 * glyphs. Mail programs show neither SVG nor the site's own fonts, so they are
 * PNGs, at twice the size they are shown. Run when the art changes:
 *
 *   node scripts/email-art.mjs
 *
 * The sea is ui/SeaScene.tsx's, at the one width an email has, and the colours
 * are ui/theme.css's.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LifeBuoy, Users, Watch } from "lucide-react";
import { chromium } from "playwright";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(REPO, "public/email");
mkdirSync(OUT, { recursive: true });

const theme = readFileSync(join(REPO, "ui/theme.css"), "utf8");
const scene = (name) =>
  theme.match(new RegExp(`--color-scene-${name}: (#[0-9a-f]{6});`))[1];
const [sky, land, sun] = ["sky", "land", "sun"].map(scene);
const font = (style) =>
  `url(data:font/woff2;base64,${readFileSync(
    join(
      REPO,
      `node_modules/@fontsource-variable/fraunces/files/fraunces-latin-opsz-${style}.woff2`,
    ),
  ).toString("base64")})`;

const glints = [
  [98, 0.8],
  [80, 0.65],
  [62, 0.5],
  [44, 0.35],
].map(
  ([width, opacity], i) =>
    `<rect x="${432 - width / 2}" y="${199 + 12 * i}" width="${width}" height="4" rx="2" opacity="${opacity}"/>`,
);
const wave = (y, length, rise, fill) =>
  `<path fill="${fill}" d="M0 ${y}q${length / 4} ${-rise} ${length / 2} 0${`t${length / 2} 0`.repeat(5)}V340H0Z"/>`;

const header = `
  <style>
    @font-face { font-family: F; src: ${font("normal")}; font-weight: 100 900; }
    @font-face { font-family: F; src: ${font("italic")}; font-weight: 100 900; font-style: italic; }
    div { position: relative; width: 600px; height: 270px; overflow: hidden; background: ${sky}; }
    svg { position: absolute; left: 0; bottom: -20px; }
    p { position: absolute; left: 40px; top: 34px; margin: 0; font: 600 32px/1 F; letter-spacing: -0.025em; color: #f1f5f4; }
    i { font-weight: 500; color: ${sun}; }
  </style>
  <div id="art">
    <svg width="600" height="340">
      <circle cx="432" cy="178" r="50" fill="${sun}"/>
      <path transform="scale(0.46875 1)" fill="${land}" d="M0 184C154 150 256 136 397 170S538 187 640 190H0Z"/>
      <rect y="190" width="600" height="150" fill="${scene("sea-1")}"/>
      <g fill="${sun}">${glints.join("")}</g>
      ${wave(245, 320, 10, scene("sea-2"))}
      ${wave(272, 427, 12, scene("sea-3"))}
      ${wave(299, 256, 10, land)}
    </svg>
    <p>wingfoil<i>.ie</i></p>
  </div>`;

const glyph = (icon) => `
  <style>
    div { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; background: ${scene("sea-2")}; color: ${sun}; }
  </style>
  <div id="art">${renderToStaticMarkup(createElement(icon, { size: 22 }))}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const [name, html] of Object.entries({
  sea: header,
  people: glyph(Users),
  session: glyph(Watch),
  lost: glyph(LifeBuoy),
})) {
  await page.setContent(
    `<style>body { margin: 0; background: transparent; }</style>${html}`,
  );
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("#art")
    .screenshot({ path: join(OUT, `${name}.png`), omitBackground: true });
}
await browser.close();
