#!/usr/bin/env node
// Retakes the small maps on the chart's Layers (src/FieldPictures.tsx): one of
// each field, in the dark and the light theme. They are the full chart itself,
// with its names and buttons put away; run this again after a change to a
// field's colours or to the chart's land and coast.
//
//   node scripts/layer-pictures.mjs                      from https://wingfoil.ie
//   node scripts/layer-pictures.mjs --base http://127.0.0.1:5190
//   node scripts/layer-pictures.mjs --only wind,tide
//   node scripts/layer-pictures.mjs --ahead wind=14,waves=14
//
// The wind, the waves and the sky are the live forecast's, so choose an hour
// with something in it: `--ahead` is how many hours from now each is taken.
// Weather is black at night, so it is taken at the next midday unless told.
//
// It writes WebP files to src/layer-pictures.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const BASE = arg("base", "https://wingfoil.ie");
const ONLY = arg("only", "wind,waves,weather,tide").split(",");
const AHEAD = Object.fromEntries(
  arg("ahead", "")
    .split(",")
    .filter(Boolean)
    .map((pair) => pair.split("="))
    .map(([field, hours]) => [field, Number(hours)]),
);
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../src/layer-pictures",
);

/** Ireland and the ocean its weather comes from. */
const ATLANTIC = { center: [-11.2, 53], zoom: 3.35 };
const irishHour = Number(
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Dublin",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date()),
);
const SCENES = {
  wind: { ...ATLANTIC, ahead: 0 },
  waves: { ...ATLANTIC, ahead: 0 },
  // Closer in: the sky's own forecast stops short of the others' in the west.
  weather: { center: [-9, 53.3], zoom: 3.85, ahead: (36 - irishHour) % 24 },
  // Malahide estuary: sand, shallows, a channel and the deep, all in one view.
  tide: { center: [-6.14, 53.465], zoom: 11.2, ahead: 0 },
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

async function take(field, theme) {
  const scene = SCENES[field];
  const context = await browser.newContext({
    // About half as big again as the button's picture, so lines stay fine.
    viewport: { width: 264, height: 148 },
    deviceScaleFactor: 2,
    locale: "en-IE",
    timezoneId: "Europe/Dublin",
  });
  await context.addInitScript(
    ([field, theme]) => {
      localStorage.setItem("wingfoil.visited.v1", "1");
      localStorage.setItem("wingfoil.theme.v1", theme);
      localStorage.setItem("wingfoil.chart.field.v1", field);
      localStorage.setItem(
        "wingfoil.map.wind.v2",
        JSON.stringify({ wash: false, particles: false }),
      );
    },
    [field, theme],
  );
  const page = await context.newPage();
  await page.goto(`${BASE}/?map`);
  await page.waitForSelector("[data-chart-time]", { timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.evaluate(({ center, zoom }) => {
    // The page keeps its map to itself: it is in a ref of the component that
    // drew the map's element, or of one above it.
    const el = document.querySelector(".maplibregl-map");
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
    let map;
    for (let fiber = el[key]; fiber && !map; fiber = fiber.return)
      for (let hook = fiber.memoizedState; hook?.next && !map; hook = hook.next)
        map = [
          hook.memoizedState?.current,
          hook.memoizedState?.current?.map,
        ].find((held) => held?.getStyle);
    if (!map) throw new Error("The chart's map was not found");
    for (const layer of map.getStyle().layers)
      if (layer.type === "symbol")
        map.setLayoutProperty(layer.id, "visibility", "none");
    map.jumpTo({ center, zoom });
  }, scene);
  await page.addStyleTag({
    content:
      "body * { visibility: hidden !important } canvas { visibility: visible !important }",
  });
  for (let i = 0; i < (AHEAD[field] ?? scene.ahead); i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(7000);
  const png = (await page.screenshot()).toString("base64");
  const blank = await context.newPage();
  const webp = await blank.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.82).split(",")[1];
  }, png);
  writeFileSync(
    join(OUT, `${field}-${theme}.webp`),
    Buffer.from(webp, "base64"),
  );
  await context.close();
}

await Promise.all(
  ["dark", "light"].map(async (theme) => {
    for (const field of ONLY) await take(field, theme);
  }),
);
await browser.close();
