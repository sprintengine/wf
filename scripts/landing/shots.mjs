#!/usr/bin/env node
// Retakes the landing page's pictures of the site (landing/web): the phone's
// screens, the laptop's Spot finder and the tide map at high and low water.
// They are screenshots of the real site, so they go stale as it changes. Run
// this again after a change that shows in them.
//
//   node scripts/landing/shots.mjs                     from https://wingfoil.ie
//   node scripts/landing/shots.mjs --base http://127.0.0.1:4173
//   node scripts/landing/shots.mjs --only phone,tide   some of them: phone, laptop, tide, events
//   node scripts/landing/shots.mjs --high 17 --low 11   the tide map's two hours, tomorrow: look up the tide first
//   node scripts/landing/shots.mjs --hour 13           the hour of today that the pages are told it is
//
// From a working copy, with the live forecast on it:
//
//   VITE_FORECAST_BASE_URL=https://data.wingfoil.ie/ npx vite --host 127.0.0.1 --port 5190
//   node scripts/landing/shots.mjs --base http://127.0.0.1:5190
//
// `events` is the phone's map with events on it, for a build that has them
// switched on. It is not one of the pictures taken unasked: its site has to be
// started with VITE_FEATURE_EVENTS=1. The events on it are made up here.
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
const DATA = "https://data.wingfoil.ie/";
const HIGH = Number(arg("high", "17"));
const LOW = Number(arg("low", "11"));
const HOUR = Number(arg("hour", "13"));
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
/**
 * Today at the hour asked for, in Ireland. The pages are told it is then, so
 * that pictures taken in the evening are not all of a dark sea with no stars.
 */
function noonIsh() {
  const now = new Date();
  const irish = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Dublin",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  return now.getTime() + (HOUR - irish) * 3600000;
}
/** A browser that has been to the site before, so that `/` is the Spot finder. */
async function fresh(options) {
  const context = await browser.newContext(options);
  await context.clock.install({ time: noonIsh() });
  await context.addInitScript(() =>
    localStorage.setItem("wingfoil.visited.v1", "1"),
  );
  // The live forecast answers the live site alone, so a working copy is handed
  // it with the header that lets it in.
  await context.route(`${DATA}**`, async (route) => {
    try {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "access-control-allow-origin": "*" },
      });
    } catch {
      await route.abort().catch(() => {});
    }
  });
  return context;
}
const PHONE_BROWSER = {
  viewport: PHONE,
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
};
/** Where the laptop's rider is: Donabate, beside the Malahide estuary. */
const RIDER = { latitude: 53.487, longitude: -6.135 };
/** Beside Dublin Bay, for the tide map. */
const CLONTARF = { latitude: 53.365, longitude: -6.19 };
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
  await page.goto(BASE + path);
  await page.waitForTimeout(12000);
}
async function rect(name, locator) {
  const box = await locator.first().boundingBox();
  rects[name] = box && [box.x, box.y, box.width, box.height].map(Math.round);
}
const button = (page, name) => page.getByRole("button", { name, exact: true });

/** Moves the map to an hour of the day it is on, with the keys. */
async function hourTo(page, hour) {
  const slider = page.getByRole("slider", { name: "Hour" }).first();
  const at = async () =>
    Number(
      /(\d\d):00/.exec(
        (await slider.getAttribute("aria-valuetext")) ?? "",
      )?.[1],
    );
  await slider.focus();
  for (let tries = 0; tries < 24 && (await at()) !== hour; tries++) {
    await page.keyboard.press((await at()) < hour ? "ArrowRight" : "ArrowLeft");
    await page.waitForTimeout(120);
  }
  if ((await at()) !== hour) throw new Error(`The map has no ${hour}:00`);
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(5000);
}

// ---- the phone
if (ONLY.includes("phone")) {
  const context = await fresh(PHONE_BROWSER);
  const page = await context.newPage();

  await open(page, "/?map");
  await rect("chart.model", page.getByText("ECMWF IFS"));
  await save(page, "phone-chart");

  await open(page, "/");
  await rect("map.hours", page.getByRole("slider", { name: "Hour" }));
  await save(page, "phone-map");

  await button(page, "List").click();
  await page.waitForTimeout(1500);
  await rect("list.card", page.locator("article"));
  await save(page, "phone-list");

  await open(page, "/spot/dun-laoghaire");
  await rect("spot.days", page.getByRole("button", { name: /^Today/ }));
  await rect(
    "spot.window",
    page.getByText("Next good time").locator("xpath=../.."),
  );
  await save(page, "phone-spot");

  await open(page, "/spot/tramore");
  const rows = button(page, "Model and rows");
  await rows.click();
  await page.waitForTimeout(500);
  await page.getByRole("switch", { name: "Models", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByText("Graph", { exact: true }).first().click();
  await page.waitForTimeout(1500);
  await rows.evaluate((el) => el.scrollIntoView({ block: "start" }));
  // Down from under the bars that stay at the top of the page.
  await page.evaluate(() => scrollBy(0, -140));
  await page.waitForTimeout(1200);
  await rect("models.head", rows);
  await save(page, "phone-models");

  await context.close();
}

// ---- the phone's map, with events on it
if (ONLY.includes("events")) {
  const context = await fresh(PHONE_BROWSER);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
  }).format(new Date());
  // Their pictures, drawn small as they are on the map.
  const picture = (shapes) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">${shapes}</svg>`)}`;
  const sunset = picture(
    '<path fill="#ff5aae" d="M0 0h96v96H0z"/><circle cx="48" cy="52" r="24" fill="#fff6fb"/><path fill="#0d2733" d="M0 58h96v38H0z"/>',
  );
  const beach = picture(
    '<path fill="#7fd0ea" d="M0 0h96v96H0z"/><path fill="#2c6c84" d="M0 38h96v58H0z"/><path fill="#dcc48a" d="M0 78 96 50v46H0z"/>',
  );
  const buoy = picture(
    '<path fill="#9cc8ae" d="M0 0h96v96H0z"/><path fill="#2c6c84" d="M0 60h96v36H0z"/><path fill="#ff8a3d" d="m48 18 22 50H26z"/>',
  );
  const event = ([spotId, kind, title, photoUrl = null], i) => ({
    id: `event-${i}`,
    kind,
    title,
    spotId,
    spotName: title,
    day: today,
    from: "08:00",
    to: "22:00",
    by: null,
    details: "",
    photoUrl,
    going: 5 + i,
    iAmGoing: false,
    mine: false,
  });
  const events = [
    ["dollymount", "session", "Sunset session", sunset],
    ["fi-lahinch-beach", "lesson", "First flights", buoy],
    ["enniscrone", "cleanup", "Beach clean", beach],
    ["fi-mountshannon-lough-derg", "meetup", "Coffee and a chat"],
    ["lough-neagh-antrim", "race", "Winter race"],
  ].map(event);
  await context.route(/\/api\/events\?/, (route) =>
    route.fulfill({ json: { events } }),
  );
  const page = await context.newPage();
  await open(page, "/");
  await save(page, "phone-events");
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
    geolocation: CLONTARF,
    permissions: ["geolocation"],
  });
  const page = await context.newPage();
  await open(page, "/");
  await page.getByRole("button", { name: /^Map layer/ }).click();
  await page.locator('[data-map-field="tide"]').click();
  await button(page, "Use my location").first().click();
  await page.waitForTimeout(5000);
  // Tomorrow, when every hour of daylight is still to come.
  await button(page, "Next day").click();
  await page.waitForTimeout(3000);
  const map = page.locator(".maplibregl-map").first();
  await hourTo(page, LOW);
  await save(page, "tide-low", { element: map, small: 842 });
  await hourTo(page, HIGH);
  await save(page, "tide-high", { element: map, small: 842 });
  await context.close();
}

await browser.close();
for (const [name, box] of Object.entries(rects))
  console.log(name, JSON.stringify(box));
