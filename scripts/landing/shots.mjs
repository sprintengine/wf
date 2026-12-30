#!/usr/bin/env node
// Retakes the landing page's pictures of the site (landing/web): the phone's
// screens, the laptop's Spot finder and the tide map at high and low water.
// They are screenshots of the real site, so they go stale as it changes. Run
// this again after a change that shows in them.
//
//   node scripts/landing/shots.mjs                     from https://wingfoil.ie
//   node scripts/landing/shots.mjs --base http://127.0.0.1:4173
//   node scripts/landing/shots.mjs --only phone,tide   some of them: phone, laptop, tide, webcam, events, community
//   node scripts/landing/shots.mjs --high 17 --low 11   the tide map's two hours, tomorrow: look up the tide first
//   node scripts/landing/shots.mjs --hour 13           the hour of today that the pages are told it is
//
// From a working copy, with the live forecast on it:
//
//   VITE_FORECAST_BASE_URL=https://data.wingfoil.ie/ npx vite --host 127.0.0.1 --port 5190
//   node scripts/landing/shots.mjs --base http://127.0.0.1:5190
//
// `events` (the phone's map with events on it) and `community` (the events
// opening out from a spot, an activity and the leaderboards) are for a site that
// has them switched on, so they are not taken unasked. It has to be a working
// copy, started with VITE_FEATURE_EVENTS=1 VITE_FEATURE_SESSIONS=1
// VITE_MARKET_DEV_USER=niamh. The pages are the real ones. What is on them is
// made up here: the events, the riders and the ride (./ride.mjs), whose figures
// the site's own code works out.
//
// It writes WebP files to public/landing with `cwebp` and `img2webp`, and the
// webcam's film with `ffmpeg`, which have to be installed (`brew install webp
// ffmpeg`), and prints where the things that the
// phone's tour points at are on each screen, for landing/web/scenes.ts.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { ride } from "./ride.mjs";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const BASE = arg("base", "https://wingfoil.ie");
const DATA = "https://data.wingfoil.ie/";
const HIGH = Number(arg("high", "17"));
const LOW = Number(arg("low", "11"));
const HOUR = Number(arg("hour", "13"));
const ONLY = arg("only", "phone,laptop,tide,webcam").split(",");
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
/** Runs `command`, and says so where it fails. */
function run(command, args) {
  const done = spawnSync(command, args, { encoding: "utf8" });
  if (done.status !== 0)
    throw new Error(`${command} failed: is it installed?\n${done.stderr}`);
}
/**
 * Opens a spot's page with its webcam drawn. The page's clock is stopped at
 * once and moved on in small steps, because a picture that finds itself on a
 * slow machine keeps still, and drawing it here is slow.
 */
async function openWebcam(page, path, large = false) {
  // Without a graphics card the page draws the water once and coarsely. Here
  // there is time for every frame, so the page is not told that there is none.
  await page.addInitScript(() => {
    const UNMASKED_RENDERER_WEBGL = 0x9246;
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === UNMASKED_RENDERER_WEBGL
        ? "graphics card"
        : getParameter.call(this, name);
    };
  });
  await page.goto(BASE + path);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  const pass = async (ms, rest = 20) => {
    for (let i = 0; i < ms / 48; i++) {
      await page.clock.runFor(48);
      await page.waitForTimeout(rest);
    }
  };
  const drawn = async (webcam) => {
    for (let i = 0; i < 200; i++) {
      if ((await webcam.getAttribute("data-drawn")) === "true") break;
      if (i === 199) throw new Error("The webcam was not drawn");
      await pass(100, 200);
    }
    // Past its fade in.
    await pass(500);
    await page.waitForTimeout(800);
  };
  await pass(1500, 300);
  const webcam = page.locator("[data-webcam-picture]");
  for (let i = 0; i < 100 && !(await webcam.count()); i++) await pass(100, 200);
  await webcam.evaluate((el) => el.scrollIntoView({ block: "end" }));
  // Up from under the edge of the screen.
  await page.evaluate(() => scrollBy(0, 26));
  if (!large) {
    await drawn(webcam);
    return webcam;
  }
  await page
    .getByRole("button", { name: /^See .* larger$/ })
    .evaluate((el) => el.click());
  await pass(500);
  await drawn(webcam.last());
  return webcam.last();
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

  await open(page, "/");
  await rect("map.hours", page.getByRole("slider", { name: "Hour" }));
  await save(page, "phone-map");

  await button(page, "List").click();
  await page.waitForTimeout(1500);
  await rect("list.card", page.locator("article"));
  await save(page, "phone-list");

  const webcam = await openWebcam(page, "/spot/malahide-estuary");
  await rect("spot.webcam", webcam);
  await save(page, "phone-spot");
  await context.close();
}

if (ONLY.includes("phone")) {
  const context = await fresh(PHONE_BROWSER);
  const page = await context.newPage();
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

// ---- the webcam: a few seconds of its water, as a film that goes round
if (ONLY.includes("webcam"))
  for (const [name, options, scale] of [
    ["webcam", { viewport: { width: 1120, height: 900 } }, 1.3],
    ["webcam-sm", { viewport: PHONE, isMobile: true, hasTouch: true }, 2],
  ]) {
    const context = await fresh({
      ...options,
      deviceScaleFactor: scale,
      colorScheme: "dark",
    });
    const page = await context.newPage();
    const webcam = await openWebcam(
      page,
      "/spot/malahide-estuary",
      name === "webcam",
    );
    // The film shows the picture alone, without the card's own controls.
    await page.addStyleTag({
      content:
        "[data-webcam] > :not([data-webcam-picture], dialog) { visibility: hidden }",
    });
    const clip = await webcam.boundingBox();
    const frames = mkdtempSync(join(tmpdir(), "webcam-"));
    // Three of the browser's own frames, so that none of the film's is the
    // one before it again.
    const STEP = 48;
    const FPS = 1000 / STEP;
    const [LONG, FADE] = [6, 1];
    for (let i = 0; i < FPS * (LONG + FADE); i++) {
      await page.clock.runFor(STEP);
      await page.screenshot({
        path: join(frames, `${String(i).padStart(4, "0")}.png`),
        clip,
      });
    }
    // Its last second fades into its first, so that it goes round unseen.
    const film = join(OUT, `${name}.mp4`);
    run("ffmpeg", [
      "-y",
      ...["-framerate", `1000/${STEP}`, "-i", join(frames, "%04d.png")],
      "-filter_complex",
      `[0]split[a][b];[a]trim=start=${FADE},setpts=PTS-STARTPTS[body];` +
        `[b]trim=end=${FADE},setpts=PTS-STARTPTS[head];` +
        `[body][head]xfade=duration=${FADE}:offset=${LONG - FADE},` +
        "crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p",
      ...["-c:v", "libx264", "-preset", "veryslow", "-crf", "29"],
      ...["-movflags", "+faststart", "-an", film],
    ]);
    // Its first frame, shown until the film has loaded.
    run("ffmpeg", ["-y", "-i", film, "-frames:v", "1", join(frames, "0.png")]);
    run("cwebp", [
      ...["-quiet", "-q", "78", join(frames, "0.png")],
      ...["-o", join(OUT, `${name}.webp`)],
    ]);
    rmSync(frames, { recursive: true });
    await context.close();
  }

// ---- the community's pages, with made-up riders on them
if (ONLY.includes("community")) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
  }).format(new Date());
  /** A page of the site, with the made-up riders behind it. */
  const community = async (options) => {
    const context = await fresh({
      deviceScaleFactor: 2,
      colorScheme: "dark",
      ...options,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/track`);
    // Its figures and its line are worked out as they are for any rider's file.
    const { lines, ...figures } = await page.evaluate(
      async (fixes) => {
        const { sessionOf } = await import("/sessions/shared/track.ts");
        const { newBlur, sharedLines } =
          await import("/sessions/shared/cut.ts");
        const { km, topKnots, jibes, minutes, ...rest } = sessionOf(fixes);
        return {
          ...{ km, topKnots, jibes, minutes: Math.round(minutes) },
          lines: sharedLines(
            { ...rest, topKnots },
            200,
            newBlur(() => 0.5),
          ),
        };
      },
      ride({
        start: { lat: 53.3975, lon: -6.0905 },
        middle: { lat: 53.4037, lon: -6.0845 },
        wind: 350,
        reach: 640,
        seed: 3,
        time: Date.parse(`${day}T10:10:00Z`),
      }),
    );
    const activity = (id, name, spotId, spotName, more) => ({
      ...{ id, name, spotId, spotName, day, ...figures },
      until: new Date(Date.now() + 20 * 3600000).toISOString(),
      published: true,
      sketch: "",
      rider: null,
      at: [-6.0845, 53.4037],
      mine: false,
      ...more,
    });
    const sessions = [
      activity("saoirse", "Saoirse", "burrow-beach", "Burrow Beach"),
      activity("tadhg", "Tadhg", "dollymount", "Dollymount", {
        minutes: 98,
        topKnots: 22.4,
      }),
    ];
    const events = [
      ["session", "Sunset session", "14:00", "16:30"],
      ["cleanup", "Bull Island clean-up", "11:00", "12:30"],
      ["lesson", "Try a wing", "12:00", "15:00"],
    ].map(([kind, title, from, to], i) => ({
      ...{ id: `event-${i}`, kind, title, day, from, to },
      ...{ spotId: "dollymount", spotName: "Dollymount" },
      ...{ by: null, details: "", photoUrl: null, photos: [] },
      ...{ going: 9 + i, iAmGoing: false, mine: false },
    }));
    const board = (values) => {
      const standings = values.map(([name, value], i) => ({
        place: i + 1,
        handle: name.toLowerCase(),
        name,
        value,
        mine: name === "Niamh",
      }));
      return { standings, mine: standings.find((one) => one.mine) ?? null };
    };
    const answers = [
      [/\/api\/events\?/, { events }],
      [/\/api\/lost-found/, { reports: [] }],
      [/\/api\/sessions(\?|$)/, { sessions }],
      [/\/api\/sessions\/[^/]+\/track/, { lines }],
      [
        /\/api\/sessions\/leaderboards/,
        {
          speed: board([
            ["Tadhg", 28.4],
            ["Saoirse", 27.6],
            ["Niamh", 26.2],
            ["Oisín", 25.7],
            ["Gráinne", 24.9],
            ["Fionn", 23.8],
            ["Clodagh", 22.1],
            ["Lorcan", 20.6],
          ]),
          distance: board([["Gráinne", 1184]]),
          longest: board([["Oisín", 61.3]]),
          jibes: board([["Saoirse", 942]]),
        },
      ],
    ];
    for (const [url, json] of answers)
      await context.route(url, (route) => route.fulfill({ json }));
    return { context, page };
  };
  /** From the top of one thing to the foot of another, and no wider than they are. */
  const between = async (page, from, to) => {
    const top = await page.locator(from).first().boundingBox();
    const foot = await page.locator(to).last().boundingBox();
    return {
      x: Math.round(foot.x),
      y: Math.floor(top.y),
      width: Math.round(foot.width),
      height: Math.ceil(foot.y + foot.height) - Math.floor(top.y),
    };
  };

  // The Spot finder's map, and what is at Dollymount sliding out of its pill.
  {
    const { context, page } = await community({
      viewport: { width: 440, height: 660 },
      isMobile: true,
      hasTouch: true,
    });
    await context.addInitScript(() =>
      localStorage.setItem(
        "wingfoil.map.centre.v1",
        JSON.stringify({ lat: 53.365, lon: -6.05 }),
      ),
    );
    await open(page, "/");
    await page.mouse.move(220, 300);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(500);
    }
    // Off the map: over a spot, the pointer would slide its list out.
    await page.mouse.move(20, 640);
    await page.waitForTimeout(6000);
    const stack = page.locator('.stack[data-stack="spot:dollymount"]');
    const frames = mkdtempSync(join(tmpdir(), "events-"));
    const shots = [];
    const shoot = async (ms) => {
      const path = join(frames, `${shots.length}.png`);
      await page.screenshot({ path });
      shots.push([path, ms]);
    };
    await save(page, "community-events-closed");
    await shoot(900);
    // Nothing on the page moves by itself from here on.
    const motion = await context.newCDPSession(page);
    await motion.send("Animation.enable");
    await motion.send("Animation.setPlaybackRate", { playbackRate: 0 });
    await stack.locator(".stack-press").tap();
    // Held, and drawn at each moment of its opening.
    const at = (ms) =>
      page.evaluate((ms) => {
        const all = document
          .querySelector(".map-stacks")
          .parentElement.getAnimations({ subtree: true })
          .filter((one) => one instanceof CSSTransition);
        for (const one of all) {
          one.pause();
          one.currentTime = ms;
        }
        return all.length;
      }, ms);
    for (let ms = 0; ms <= 680; ms += 40) {
      if (!(await at(ms)) && !ms) throw new Error("The list did not slide out");
      await shoot(40);
    }
    await page.evaluate(() => {
      for (const one of document.getAnimations())
        if (one instanceof CSSTransition) one.finish();
    });
    await motion.send("Animation.setPlaybackRate", { playbackRate: 1 });
    await page.waitForTimeout(300);
    await shoot(1000);
    await save(page, "community-events");
    run("img2webp", [
      ...["-loop", "1", "-lossy", "-q", "74", "-m", "6"],
      ...shots.flatMap(([path, ms]) => ["-d", String(ms), path]),
      ...["-o", join(OUT, "community-events-open.webp")],
    ]);
    rmSync(frames, { recursive: true });
    await context.close();
  }

  // An activity and the leaderboards, each as wide as its place on the page.
  for (const [name, path, [wide, small], from, to] of [
    [
      "community-activity",
      "/activity/saoirse",
      [588, 390],
      "[data-session-page] h1",
      "[data-session-page] dl",
    ],
    [
      "community-leaderboards",
      "/leaderboards",
      [1080, 390],
      '[role="group"][aria-label="Leaderboard"]',
      'section[aria-label="Top speed"]',
    ],
  ])
    for (const [as, width] of [
      [name, wide],
      [`${name}-sm`, small],
    ]) {
      const { context, page } = await community({
        viewport: { width, height: 1400 },
      });
      await open(page, path);
      await save(page, as, {
        shot: { clip: await between(page, from, to) },
      });
      await context.close();
    }
}

await browser.close();
for (const [name, box] of Object.entries(rects))
  console.log(name, JSON.stringify(box));
