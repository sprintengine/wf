#!/usr/bin/env node
// Retakes the landing page's pictures of the site (landing/web): the phone's
// screens, the laptop's, and the film of the tide in Malahide estuary.
// They are screenshots of the real site, so they go stale as it changes. Run
// this again after a change that shows in them.
//
//   node scripts/landing/shots.mjs                     from https://wingfoil.ie
//   node scripts/landing/shots.mjs --base http://127.0.0.1:4173
//   node scripts/landing/shots.mjs --only phone,tide   some of them: phone, laptop, tide, community, webcam, keel
//   node scripts/landing/shots.mjs --hour 13           the hour of today that the pages are told it is
//
// The phone's and the laptop's stand in for the site itself, which runs there
// (landing/web/live.ts). `tide` reads the working copy's own modules, so it is
// for one alone. From a working copy, with the live forecast on it:
//
//   VITE_FORECAST_BASE_URL=https://data.wingfoil.ie/ npx vite --host 127.0.0.1 --port 5190
//   node scripts/landing/shots.mjs --base http://127.0.0.1:5190
//
// `community` (the events opening out from a spot, an activity and the
// leaderboards) is for a site that has them switched on, so it is not taken
// unasked. It has to be a working
// copy, started with VITE_FEATURE_EVENTS=1 VITE_FEATURE_SESSIONS=1
// VITE_MARKET_DEV_USER=niamh. The pages are the real ones. What is on them is
// made up here: the events, the riders and the ride (./ride.mjs), whose figures
// the site's own code works out.
//
// `webcam` (a rider's video on "Add a webcam", behind it the webcam made of it)
// needs that page too: a working copy with VITE_FEATURE_COMMENTS=1 and
// VITE_MARKET_DEV_USER=niamh, the video as Motion JPEG, and where it was
// filmed: --video beach.mjpeg --at 53.47,-6.12,163 (the last the way it looks).
// The film of the webcam's water is made apart: webcam.mp4 and webcam-sm.mp4.
//
// It writes WebP files to public/landing with `cwebp` and `img2webp`, and
// the film with `ffmpeg` (`brew install webp ffmpeg`), and prints where the
// finger comes down on each screen, for the tours in landing/web/scenes.ts.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { faceOf } from "./faces.mjs";
import { ride } from "./ride.mjs";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const BASE = arg("base", "https://wingfoil.ie");
const DATA = "https://data.wingfoil.ie/";
const HOUR = Number(arg("hour", "13"));
const ONLY = arg("only", "phone,laptop").split(",");
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/landing",
);
mkdirSync(OUT, { recursive: true });

/** The page's part of each screen (`size` of the tours in landing/web/scenes.ts). */
const PHONE = { width: 402, height: 815 };
const LAPTOP = { width: 1280, height: 800 };
/** Where each finder looks round. */
const DONABATE = "/?tab=near&near=53.476,-6.118";
const KILCREA = "/?tab=near&near=53.469,-6.176";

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
async function fresh(options, from = browser) {
  const context = await from.newContext(options);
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
async function openWebcam(page, path) {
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
  await drawn(webcam);
  return { webcam, pass };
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

// ---- the phone: the map round Donabate, the list, and Donabate's own page
if (ONLY.includes("phone")) {
  const context = await fresh(PHONE_BROWSER);
  const page = await context.newPage();
  await open(page, DONABATE);
  const list = button(page, "List");
  await rect("phone.list", list);
  await save(page, "phone-map");
  await list.click();
  await page.waitForTimeout(1500);
  const card = page.locator('article:has(a[href="/spot/donabate"])').first();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(800);
  await rect("phone.spot", card);
  await save(page, "phone-list");
  await context.close();

  // Taller than the phone: the tour moves it up to the webcam.
  const long = await fresh({
    ...PHONE_BROWSER,
    viewport: { width: PHONE.width, height: 1400 },
  });
  const spot = await long.newPage();
  const { webcam } = await openWebcam(spot, "/spot/donabate?at=best");
  await spot.evaluate(() => scrollTo(0, 0));
  await rect("phone.webcam", webcam);
  await save(spot, "phone-spot");
  await long.close();
}

// ---- the laptop: Kilcrea's page on its graph, at the hours that a finger
// drags it to (LAPTOP_TOUR in landing/web/scenes.ts)
if (ONLY.includes("laptop")) {
  const context = await fresh({
    viewport: LAPTOP,
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  await context.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({ spotHours: "graph", nightHours: "hide" }),
    ),
  );
  const page = await context.newPage();
  const { pass } = await openWebcam(page, "/spot/kilcrea?at=best");
  await page.evaluate(() => scrollTo(0, 64));
  const line = await page.locator("[data-cursor-line]").first().boundingBox();
  const start = line.x + line.width / 2;
  // Parts of the way from the best hour to the end, each of them by day.
  for (const [i, part] of [0, 1 / 3, 0.76, 1].entries()) {
    const x = Math.round(start + (LAPTOP.width - 60 - start) * part);
    console.log("laptop.across", i, x);
    await page.mouse.move(x, 700);
    await pass(900);
    await page.waitForTimeout(800);
    await save(page, `laptop-${i}`);
  }
  await context.close();
}

// ---- the tide going out of Malahide estuary and coming in, on the tide map
if (ONLY.includes("tide")) {
  // TIDE in landing/web/scenes.ts, which says the hour and the height over it.
  const TIDE = { low: 0.5, high: 4 };
  const HALF = 145;
  const context = await fresh({
    viewport: { width: 1088, height: 612 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await open(page, KILCREA);
  await button(page, /^Map layer/).click();
  await page.locator('[data-map-field="tide"]').click();
  await page.evaluate(async () => {
    // The map itself, which the component keeps in a ref.
    const found = (fiber) => {
      for (; fiber; fiber = fiber.return)
        for (let hook = fiber.memoizedState; hook?.next; hook = hook.next)
          if (
            typeof hook.memoizedState?.current?.setPaintProperty === "function"
          )
            return hook.memoizedState.current;
      return null;
    };
    let map = null;
    for (
      let el = document.querySelector(".maplibregl-map");
      el && !map;
      el = el.parentElement
    )
      map = found(
        el[Object.keys(el).find((key) => key.startsWith("__reactFiber"))],
      );
    window.tideMap = map;
    map.setMaxZoom(18);
    map.jumpTo({ center: [-6.137, 53.4615], zoom: 13.1 });
  });
  await page.waitForTimeout(8000);
  const frames = mkdtempSync(join(tmpdir(), "tide-"));
  const named = (i) => join(frames, `${String(i).padStart(3, "0")}.png`);
  for (let i = 0; i < HALF; i++) {
    const { low, high } = TIDE;
    const turn = Math.cos((Math.PI * i) / (HALF - 1));
    const picture = await page.evaluate(
      async (tide) => {
        const { basinLevel, foilColours, foilRamp } =
          await import("/force5/src/foilDepth.ts");
        const index = (window.foilIndex ??= await (
          await fetch("/foildepth/index.json")
        ).json());
        const map = window.tideMap;
        const colours = foilColours(getComputedStyle(document.documentElement));
        for (const area of index.areas)
          if (map.getLayer(`foil-${area.id}`))
            map.setPaintProperty(
              `foil-${area.id}`,
              "color-relief-color",
              foilRamp(
                area.level ? basinLevel(area.level, tide) : tide,
                colours,
                {
                  dryCeiling: area.dryCeilingMetres,
                  floor: index.floorMetres,
                  deep: index.deepMetres,
                },
              ),
            );
        return new Promise((done) => {
          map.once("render", () => done(map.getCanvas().toDataURL()));
          map.triggerRepaint();
        });
      },
      (high + low) / 2 + ((high - low) / 2) * turn,
    );
    writeFileSync(named(i), Buffer.from(picture.split(",")[1], "base64"));
    // The way in is the way out, backwards.
    if (i && i < HALF - 1) copyFileSync(named(i), named(2 * (HALF - 1) - i));
  }
  for (const [name, size] of [
    ["tide", "1600:900"],
    ["tide-sm", "1120:630"],
  ])
    run("ffmpeg", [
      ...["-y", "-loglevel", "error", "-framerate", "24"],
      ...["-i", join(frames, "%03d.png")],
      ...["-vf", `scale=${size}:flags=lanczos,format=yuv420p`],
      ...["-c:v", "libx264", "-preset", "slow", "-crf", "28"],
      ...["-movflags", "+faststart", "-an", join(OUT, `${name}.mp4`)],
    ]);
  run("cwebp", [
    ...["-quiet", "-q", "82", "-resize", "1600", "900", named(0)],
    ...["-o", join(OUT, "tide.webp")],
  ]);
  rmSync(frames, { recursive: true });
  await context.close();
}

// ---- Keel Beach from above, under the settings card's ride circle: the site's
// own satellite picture of it
const fromAbove = async (id) => {
  const list = JSON.parse(
    readFileSync(join(OUT, "../satellite/spots.json"), "utf8"),
  );
  const { high } = list.spots.find((spot) => spot.id === id);
  const picture = await fetch(`${DATA}${list.base}${high}`);
  if (!picture.ok) throw new Error(`${high}: ${picture.status}`);
  return Buffer.from(await picture.arrayBuffer());
};
if (ONLY.includes("keel"))
  writeFileSync(join(OUT, "keel.webp"), await fromAbove("keel"));

// ---- a spot filmed on "Add a webcam", with the rider's video as the camera
if (ONLY.includes("webcam")) {
  const [latitude, longitude, facing] = arg("at", "").split(",").map(Number);
  const phone = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${arg("video")}`,
    ],
  });
  const context = await fresh(
    {
      ...PHONE_BROWSER,
      geolocation: { latitude, longitude, accuracy: 8 },
      permissions: ["geolocation", "camera"],
    },
    phone,
  );
  const page = await context.newPage();
  await open(page, "/add-webcam");
  await button(page, "Take video").tap();
  await button(page, "Start filming").tap();
  // Held upright, its back to what it films.
  await page.evaluate((alpha) => {
    for (let i = 0; i < 3; i++)
      window.dispatchEvent(
        new DeviceOrientationEvent("deviceorientationabsolute", {
          ...{ alpha, beta: 90, gamma: 0, absolute: true },
        }),
      );
  }, 360 - facing);
  await page.waitForTimeout(34000);
  await button(page, "Stop filming").tap();
  // Far enough out to see the water that it looks over.
  await page.waitForTimeout(4000);
  await button(page, "Zoom out").tap();
  await page.waitForTimeout(8000);
  await save(page, "phone-webcam");
  await phone.close();
}

// ---- the community's pages, with made-up riders on them
if (ONLY.includes("community")) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
  }).format(new Date());
  /** The first event's picture, and what it says. */
  const beach = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500"><image width="1200" height="500" preserveAspectRatio="xMidYMid slice" href="data:image/webp;base64,${(await fromAbove("dollymount")).toString("base64")}"/></svg>`;
  const BEACH = "/landing/dollymount";
  const SESSION = "All levels welcome. Meet at the car park at 13:30.";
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
    ];
    const events = [
      ["session", "Sunset session", "14:00", "16:30", SESSION, BEACH],
      ["cleanup", "Bull Island clean-up", "11:00", "12:30", "", null],
    ].map(([kind, title, from, to, details, photoUrl], i) => ({
      ...{ id: `event${i}`, kind, title, day, from, to, details },
      ...{ spotId: "dollymount", spotName: "Dollymount" },
      ...{ by: null, photoUrl, photos: [] },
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
      [/\/api\/events\/event0$/, events[0]],
      [/\/api\/lost-found/, { reports: [] }],
      [/\/api\/comments/, { comments: [], count: 0, more: false }],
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
    await context.route(`**${BEACH}`, (route) =>
      route.fulfill({ body: beach, contentType: "image/svg+xml" }),
    );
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

  // The Spot finder's map: a finger presses Dollymount, what is there slides
  // out, and it presses the first event, whose page opens.
  {
    const { context, page } = await community({
      viewport: { width: 440, height: 625 },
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
    // The map alone: its bars would be cut off by the tile's edges.
    await page.addStyleTag({
      content:
        ".chart-tools, .narrow-foot { visibility: hidden !important } .narrow-foot * { visibility: hidden !important }",
    });
    // Off the map: over a spot, the pointer would slide its list out.
    await page.mouse.move(20, 605);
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
    await shoot(700);
    /** The finger, as on the page's phone (landing.css `.ld-tap`): `on` 0 to 1. */
    const finger = ([x, y], on, pressed = false) =>
      page.evaluate(
        ([x, y, on, pressed]) => {
          const dot =
            document.querySelector("#finger") ??
            document.documentElement.appendChild(
              Object.assign(document.createElement("div"), { id: "finger" }),
            );
          dot.style.cssText = `position:fixed;left:${x - 24}px;top:${y - 24}px;width:48px;height:48px;box-sizing:border-box;border-radius:50%;border:2px solid #fff;background:rgb(255 255 255 / ${pressed ? 0.6 : 0.35});opacity:${on};transform:scale(${pressed ? 0.8 : 1.6 - 0.6 * on});pointer-events:none;z-index:2147483647`;
        },
        [x, y, on, pressed],
      );
    const middle = async (of) => {
      const box = await of.boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    /** It comes to a place, from another if it is there already, and presses. */
    const press = async (to, from) => {
      const steps = from ? 12 : 5;
      for (let i = 1; i <= steps; i++) {
        const part = i / steps;
        const eased = part * part * (3 - 2 * part);
        const at = from
          ? to.map((end, k) => from[k] + (end - from[k]) * eased)
          : to;
        await finger(at, from ? 1 : part);
        await shoot(40);
      }
      await shoot(300);
      await finger(to, 1, true);
      await shoot(160);
      await finger(to, 1);
      await shoot(80);
    };
    const pill = stack.locator(".stack-press");
    const spot = await middle(pill);
    await press(spot);
    // Nothing on the page moves by itself from here on.
    const motion = await context.newCDPSession(page);
    await motion.send("Animation.enable");
    await motion.send("Animation.setPlaybackRate", { playbackRate: 0 });
    await pill.tap();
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
    await shoot(900);
    await finger(spot, 0);
    await save(page, "community-events");
    const event = page.getByText("Sunset session").first();
    const row = await middle(event);
    await press(row, spot);
    await event.tap();
    await page.locator("[data-event-page] img").waitFor();
    await page.locator("[data-event-graph]").waitFor();
    await page.waitForTimeout(1500);
    for (const on of [1, 0.6, 0.3, 0]) {
      await finger(row, on);
      await shoot(40);
    }
    await shoot(2200);
    // Down to the forecast for its hours.
    const down = await page.evaluate(() => {
      const card = document.querySelector("[data-event-forecast]");
      return Math.round(card.getBoundingClientRect().bottom + 24 - innerHeight);
    });
    for (let i = 1; i <= 9; i++) {
      const part = i / 9;
      await page.evaluate(
        (y) => scrollTo({ top: y, behavior: "instant" }),
        down * part * part * (3 - 2 * part),
      );
      await shoot(40);
    }
    await shoot(4200);
    // For ever: the page starts it once the map is in view.
    run("img2webp", [
      ...["-loop", "0", "-lossy", "-q", "74", "-m", "6"],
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
      // The made-up riders' photos, where the site has a letter for each.
      const names = await page
        .locator("ol li a")
        .evaluateAll((links) => links.map((a) => a.textContent.split(" ")[0]));
      await page.evaluate(
        (faces) => {
          for (const [name, src] of faces)
            for (const li of document.querySelectorAll("ol li")) {
              if (!li.querySelector("a")?.textContent.startsWith(name))
                continue;
              const face = li.querySelector('span[aria-hidden="true"]');
              const photo = Object.assign(new Image(), { src });
              photo.style.cssText = "width:100%;height:100%;border-radius:50%";
              face.replaceChildren(photo);
            }
        },
        names.map((name) => [name, faceOf(name)]),
      );
      await page.waitForTimeout(200);
      await save(page, as, {
        shot: { clip: await between(page, from, to) },
      });
      await context.close();
    }
}

await browser.close();
for (const [name, box] of Object.entries(rects))
  console.log(name, JSON.stringify(box));
