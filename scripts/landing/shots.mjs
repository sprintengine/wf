#!/usr/bin/env node
// Retakes the landing page's pictures of the site (landing/web): the phone's
// screens, the laptop's Spot finder and the tide map at high and low water.
// They are screenshots of the real site, so they go stale as it changes. Run
// this again after a change that shows in them.
//
//   node scripts/landing/shots.mjs                     from https://wingfoil.ie
//   node scripts/landing/shots.mjs --base http://127.0.0.1:4173
//   node scripts/landing/shots.mjs --only phone,tide   some of them: phone, laptop, tide
//   node scripts/landing/shots.mjs --high 10 --low 4   the tide map's two hours, counted from now
//
// It writes WebP files to public/landing with `cwebp`, which has to be
// installed (`brew install webp`), and prints where the things that the
// phone's tour points at are on each screen, for landing/web/scenes.ts.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const BASE = arg("base", "https://wingfoil.ie");
const HIGH = Number(arg("high", "10"));
const LOW = Number(arg("low", "4"));
const ONLY = arg("only", "phone,laptop,tide").split(",");
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/landing",
);
mkdirSync(OUT, { recursive: true });

/** The page's part of a phone's screen, between the status bar and the browser's bar. */
const PHONE = { width: 390, height: 694 };
const LAPTOP = { width: 1440, height: 900 };

const browser = await chromium.launch();
/** A browser that has been to the site before, so that `/` is the Spot finder. */
async function fresh(options) {
  const context = await browser.newContext(options);
  await context.addInitScript(() =>
    localStorage.setItem("wingfoil.visited.v1", "1"),
  );
  return context;
}
/** Where the laptop's rider is: Donabate, beside the Malahide estuary. */
const RIDER = { latitude: 53.487, longitude: -6.135 };
const rects = {};

async function save(page, name, options = {}) {
  const png = join(OUT, `${name}.png`);
  await (options.element ?? page).screenshot({ path: png, ...options.shot });
  const webp = (extra, to) => {
    const done = spawnSync("cwebp", [
      "-quiet",
      "-q",
      "80",
      ...extra,
      png,
      "-o",
      join(OUT, to),
    ]);
    if (done.status !== 0) throw new Error("cwebp failed: is it installed?");
  };
  webp([], `${name}.webp`);
  // A wide picture also gets a copy at half its width, for a small screen.
  if (options.small)
    webp(["-resize", String(options.small), "0"], `${name}-sm.webp`);
  rmSync(png);
}
async function open(page, path) {
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
}
async function rect(name, locator) {
  const box = await locator.first().boundingBox();
  rects[name] = box && [box.x, box.y, box.width, box.height].map(Math.round);
}
const button = (page, name) => page.getByRole("button", { name, exact: true });

/** Moves the map's hour on by a number of hours, with the keys. */
async function scrub(page, hours) {
  await page.getByRole("slider", { name: "Hour" }).first().focus();
  for (let i = 0; i < Math.abs(hours); i++) {
    await page.keyboard.press(hours > 0 ? "ArrowRight" : "ArrowLeft");
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(3500);
}

// ---- the phone
if (ONLY.includes("phone")) {
  const context = await fresh({
    viewport: PHONE,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();

  await open(page, "/?map");
  await rect("chart.model", page.getByText("ECMWF IFS"));
  await save(page, "phone-chart");

  await open(page, "/");
  await button(page, "Wind").click();
  await page.waitForTimeout(2000);
  await rect("map.fields", button(page, "Wind").locator(".."));
  await save(page, "phone-map");

  await button(page, "List").click();
  await page.waitForTimeout(1500);
  await rect("list.card", page.locator("article"));
  await save(page, "phone-list");

  await open(page, "/spot/dun-laoghaire");
  await rect("spot.days", page.getByRole("button", { name: /^Today/ }));
  await rect(
    "spot.window",
    page.getByRole("button", { name: /Next good window/ }),
  );
  await save(page, "phone-spot");

  await open(page, "/spot/sandymount");
  const rows = button(page, "Model and rows");
  await rows.click();
  await page.waitForTimeout(500);
  await page.getByRole("switch", { name: "Models", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  await rows.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, 40));
  await page.waitForTimeout(1200);
  await rect("models.head", rows);
  await save(page, "phone-models");

  await context.close();
}

// ---- the laptop
if (ONLY.includes("laptop")) {
  const context = await fresh({
    viewport: LAPTOP,
    deviceScaleFactor: 1.5,
    colorScheme: "dark",
    geolocation: RIDER,
    permissions: ["geolocation"],
  });
  const page = await context.newPage();
  await open(page, "/");
  await button(page, "Use my location").first().click();
  await page.waitForTimeout(6000);
  // Closer, on Donabate and the Malahide estuary.
  await page.mouse.move(925, 470);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(4000);
  await rect("finder.next", button(page, "Next day"));
  await rect("finder.card", page.locator("article"));
  await save(page, "laptop-day-1", { small: 1080 });
  for (const day of [2, 3]) {
    await button(page, "Next day").click();
    await page.waitForTimeout(2000);
    await save(page, `laptop-day-${day}`, { small: 1080 });
  }
  const tall = await fresh({
    viewport: { width: LAPTOP.width, height: 2400 },
    deviceScaleFactor: 1.5,
    colorScheme: "dark",
    geolocation: RIDER,
    permissions: ["geolocation"],
  });
  const long = await tall.newPage();
  await open(long, "/");
  await button(long, "Use my location").first().click();
  await long.waitForTimeout(6000);
  const card = await long.locator("article").first().boundingBox();
  await save(long, "laptop-list", {
    shot: {
      clip: {
        x: 0,
        y: Math.round(card.y) - 8,
        width: Math.round(card.x * 2 + card.width),
        height: 2400 - Math.round(card.y) + 8,
      },
    },
  });
  rects["finder.list"] = [
    0,
    Math.round(card.y) - 8,
    Math.round(card.x * 2 + card.width),
    2400,
  ];
  await tall.close();
  await context.close();
}

// ---- the tide map, at high and low water
if (ONLY.includes("tide")) {
  const context = await fresh({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  await open(page, "/");
  await page.mouse.move(1196, 478);
  for (let i = 0; i < 7; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(450);
  }
  await page.mouse.move(1190, 430);
  await page.mouse.down();
  await page.mouse.move(800, 430, { steps: 12 });
  await page.mouse.up();
  await page.mouse.move(840, 470);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(3000);
  const map = page.locator(".maplibregl-map").first();
  await scrub(page, LOW);
  await save(page, "tide-low", { element: map, small: 842 });
  await scrub(page, HIGH - LOW);
  await save(page, "tide-high", { element: map, small: 842 });
  await context.close();
}

await browser.close();
for (const [name, box] of Object.entries(rects))
  console.log(name, JSON.stringify(box));
