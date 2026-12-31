/**
 * Draw the pictures a shared link shows, 1200×630, from the drawn wordmarks
 * (ui/Wordmark.tsx): public/og.png is wingfoil.ie's and public/og-uk.png
 * wingfoiler's (site/shared/brand.ts). Run when a mark or the words change:
 *
 *   npx tsx scripts/share-pictures.ts
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BRANDS } from "../site/shared/brand.ts";
import { WordmarkArt } from "../ui/Wordmark.tsx";

const root = new URL("../", import.meta.url);
const inter = readFileSync(
  new URL(
    "node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2",
    root,
  ),
).toString("base64");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const { id, placeTitle, shareImage } of Object.values(BRANDS)) {
  const mark = createElement(WordmarkArt, { brand: id, accent: "accent" });
  await page.setContent(`<style>
    @font-face { font-family: Inter; src: url(data:font/woff2;base64,${inter}); font-weight: 100 900; }
    body { margin: 0; height: 630px; display: grid; place-content: center; background: #0c0c0e; color: #f2f2f4; font-size: 191px; }
    svg { display: block; overflow: visible; }
    p { margin: 34px 0 0 4px; font: 500 40px/1 Inter; color: #8f8f99; }
    .accent { color: #ff5aae; }
  </style>${renderToStaticMarkup(mark)}<p>Wing foil forecast, ${placeTitle}</p>`);
  await page.evaluate(() => document.fonts.ready);
  const path = `public/${shareImage}`;
  const png = await page.screenshot({ path: new URL(path, root).pathname });
  console.log(`${path}: ${png.length} bytes`);
}
await browser.close();
