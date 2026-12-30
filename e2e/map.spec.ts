import type { Route } from "@playwright/test";
import { momentWords } from "../src/stripHours";
import {
  barWhen,
  chartModelStored,
  chooseChartModel,
  chooseSpot,
  closeLayers,
  expect,
  openFromMenu,
  openLayers,
  scrubBar,
  setLayer,
  setRider,
  settingsDialog,
  chosenName,
  chosenPlace,
  steadyFrames,
  test,
  timeSlider,
  zoomInOnce,
  zoomOutOnce,
  type Page,
  layerChoice,
  layerTile,
  openCounty,
} from "./fixtures";
import { SAMPLE_CLOCK, sampleStrip, stripAt } from "./columns";
import { readSample } from "./sample";
import { clock } from "../src/strip";
import { readFileSync } from "node:fs";

const manifest = readSample("latest");
/**
 * The bathymetry's versioned path on the data host (chartStyle.ts, written by
 * scripts/foildepth/publish.py); the e2e site serves it from public-data/.
 */
const BATHY_PATH = /BATHY_PATH = "([^"]+)"/.exec(
  readFileSync("force5/src/chartStyle.ts", "utf8"),
)![1];
const harmonie = readSample("harmonie");

/** The scrub bar's words for a column's time: "Today, 22:00". */
const pillTime = (time: number) => momentWords(time, SAMPLE_CLOCK.getTime());

/** The chosen spot's name in the scrub bar, a link to its page; none with nothing chosen. */
const cardName = (page: Page) => chosenName(page);

/** The point tapped on the open map: its mark's name, a place's or its coordinates. */
const pickName = (page: Page) => page.locator(".pick-mark .pick-lab");

/**
 * The chart, up: every light placed and rated over the whole of Ireland,
 * nothing chosen; with `spot`, that spot then chosen with a tap on its
 * light, the chart flown to it and the scrub bar naming it.
 */
export async function openChart(
  page: Page,
  width = 1440,
  height = 900,
  spot: string | null = null,
) {
  await page.setViewportSize({ width, height });
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(chosenPlace(page)).toHaveCount(0);
  if (spot) await chooseSpot(page, spot);
}

/** Find a spot by name in the search and take the first result. */
export async function findSpot(page: Page, words: string, pick?: RegExp) {
  // On the chart, and on a phone, the field is folded into a round button.
  const open = page.locator("[data-spot-search-open]");
  if (await open.isVisible()) await open.click();
  await page.getByRole("combobox", { name: "Search spots" }).fill(words);
  const rows = page.getByRole("listbox", { name: "Spots" }).getByRole("option");
  await (pick ? rows.filter({ hasText: pick }) : rows).first().click();
}

/** Somewhere on the chart with no light or box over it. */
async function openWater(page: Page) {
  const canvas = page.locator(".maplibregl-canvas");
  const box = (await canvas.boundingBox())!;
  return page.evaluate((box) => {
    for (let y = 300; y < box.height - 360; y += 30)
      for (let x = 700; x > 120; x -= 30) {
        const hit = document.elementFromPoint(box.x + x, box.y + y);
        if (hit?.tagName === "CANVAS") return { x, y };
      }
    return { x: 600, y: 300 };
  }, box);
}

/** Which model the chart's Layers say it draws, by its name there. */
async function expectModel(page: Page, name: string) {
  await openLayers(page);
  await expect(
    layerChoice(page, "Wind model").locator("option:checked"),
  ).toHaveText(name);
  await closeLayers(page);
}

test("the chart opens on paper: its round buttons, the lights and a flush scrub bar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openChart(page, 800, 844, "brandon");
  await expect(page.locator(".map-loading")).toHaveCount(0);
  // The chart is the chart alone: no top bar over it, and no Force5 logo or
  // glass; its search, Layers and menu float over it as round buttons.
  await expect(page.locator("[data-top-bar]")).toBeHidden();
  await expect(
    page.locator(".force5-logo, .platform-brand, .glass"),
  ).toHaveCount(0);
  const tools = page.locator("[data-chart-tools]");
  await expect(
    tools.getByRole("button", { name: "Search spots" }),
  ).toBeVisible();
  for (const name of ["On the map", "Site menu"])
    await expect(tools.getByRole("button", { name })).toBeVisible();
  for (const box of ["[data-chart-tools] button", ".scrub"]) {
    const filter = await page
      .locator(box)
      .first()
      .evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(filter === "none" || filter === "", box).toBe(true);
  }
  // The chart's foot, the full width and down to the bottom edge: no frame
  // round the chart.
  const foot = (await page.locator(".map-footer").boundingBox())!;
  expect(foot.x).toBe(0);
  expect(foot.width).toBe(800);
  expect(foot.y + foot.height).toBe(844);
  await expect(page.locator(".map-neat, .nl-t")).toHaveCount(0);
  // The chart's time in a bar over its foot, the strip of hours zoomed in
  // to them, most of a day across, never the week. The spot chosen is named
  // in the bar, with its forecast under the hours, and the bar keeps under
  // a third of the window.
  const bar = (await scrubBar(page).boundingBox())!;
  expect(bar.height).toBeLessThan(844 / 3);
  await expect(cardName(page)).toHaveText("Brandon Bay", { timeout: 30000 });
  const across = Number(
    await scrubBar(page)
      .locator("[data-time-strip]")
      .getAttribute("data-hours-across"),
  );
  expect(across).toBeGreaterThanOrEqual(12);
  expect(across).toBeLessThanOrEqual(36);
  // Nothing else is on the chart: the rider's spots are in the menu.
  await expect(page.locator(".side")).toHaveCount(0);
  const slider = timeSlider(page);
  await slider.focus();
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await expect(slider).toHaveAttribute("max", String(sampleStrip.length - 1));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator(".map-error")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the depths are one static file, read by range requests, and only once turned on", async ({
  page,
}) => {
  const response = await page.request.get(`/${BATHY_PATH}`, {
    headers: { Range: "bytes=0-126" },
  });
  expect(response.status()).toBe(206);
  expect(response.headers()["content-range"]).toMatch(/^bytes 0-126\/\d+$/);
  const head = await response.body();
  // A PMTiles v3 archive opens with its name and version.
  expect(head.subarray(0, 7).toString("latin1")).toBe("PMTiles");
  expect(head[7]).toBe(3);
  // The chart reads none of it while the Depths are off, as they are on a
  // first visit and for a rider whose store still says the old parts were on.
  await page.addInitScript(() =>
    localStorage.setItem(
      "wingfoil.map.layers.v1",
      JSON.stringify({ tints: true, soundings: true, relief: true }),
    ),
  );
  const ranged: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(`/${BATHY_PATH}`))
      ranged.push(request.headers()["range"] ?? "none");
  });
  await openChart(page);
  await steadyFrames(page);
  expect(ranged).toEqual([]);
  // Turned on, it asks for it through the protocol, not as a whole download.
  await setLayer(page, "Depths", true);
  await expect.poll(() => ranged.length).toBeGreaterThan(0);
  expect(ranged.every((range) => /^bytes=\d+-\d+$/.test(range))).toBe(true);
  // And the choice is kept for the next visit.
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("wingfoil.map.layers.v1")!).depths,
    ),
  ).toBe(true);
});

test("finding a spot flies there and focuses it, with no box over the map; Escape clears it", async ({
  page,
}) => {
  await openChart(page, 1440, 900, null);
  const map = page.locator(".map-canvas");
  await expect(map).not.toHaveClass(/is-focus/);
  await findSpot(page, "Dollymount");
  await expect(map).toHaveClass(/is-focus/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(cardName(page)).toHaveText("Dollymount");
  // The other lights stay at full strength, to be compared with it.
  await expect
    .poll(() =>
      page
        .locator('[data-spot-id="brandon"] > svg')
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBe(1);
  await expect
    .poll(() =>
      page
        .locator('[data-spot-id="dollymount"] > svg')
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBe(1);
  // Its light is the selected one, a size up, and the scrub bar names it.
  await expect(page.locator('[data-spot-id="dollymount"]')).toHaveClass(
    /\bsel\b/,
  );
  // No ring is drawn round it (2026-11-08): its light pill marks it.
  await expect(page.locator(".map-focus")).toHaveAttribute("data-focus", "off");
  await expect(page.locator(".map-focus > *")).toHaveCount(0);
  // The wind stays at full strength.
  await expect(page.locator(".particle-canvas")).toHaveCSS("opacity", "1");

  await page.keyboard.press("Escape");
  await expect(map).not.toHaveClass(/is-focus/);
  await expect(page.locator(".map-focus")).toHaveAttribute("data-focus", "off");
  await expect(page.locator(".map-focus > *")).toHaveCount(0);

  // Clearing the focus is not choosing another place: the link keeps it.
  await expect(page).toHaveURL(/[?&]spot=dollymount$/);
});

test("a tap on the open map marks that point, named, and focuses on it", async ({
  page,
}) => {
  await openChart(page, 1440, 900, null);
  const map = page.locator(".map-canvas");
  await steadyFrames(page);
  const at = await openWater(page);
  await page.locator(".maplibregl-canvas").click({ position: at });
  // Marked where it was, named by the nearest place or its coordinates, not
  // a riding spot's; no spot is named in the scrub bar, and no week is drawn
  // under the chart.
  const name = pickName(page);
  await expect(page.locator(".pick-mark")).toHaveCount(1);
  await expect(name).not.toHaveText("");
  await expect(name).not.toHaveText("Brandon Bay");
  await expect(map).toHaveClass(/is-focus/);
  await expect(chosenName(page)).toHaveCount(0);
  await expect(scrubBar(page).locator("[data-curve]")).toHaveCount(0);
  // A double tap zooms and picks nothing: beside the point, on open water.
  const before = await name.textContent();
  const twice = await page.evaluate((at) => {
    const canvas = document.querySelector(".maplibregl-canvas")!;
    const box = canvas.getBoundingClientRect();
    for (const dx of [-40, 40, -80, 80, -120, 120])
      for (const dy of [0, -40, 40])
        if (
          document.elementFromPoint(box.x + at.x + dx, box.y + at.y + dy) ===
          canvas
        )
          return { x: at.x + dx, y: at.y + dy };
    return { x: at.x - 40, y: at.y };
  }, at);
  await page.locator(".maplibregl-canvas").dblclick({ position: twice });
  await page.waitForTimeout(500);
  await expect(name).toHaveText(before!);
  // Escape clears the focus, and a light chooses a riding place again.
  await page.keyboard.press("Escape");
  await expect(map).not.toHaveClass(/is-focus/);
  await findSpot(page, "Dollymount");
  await expect(cardName(page)).toHaveText("Dollymount");
  await expect(page.locator(".pick-mark")).toHaveCount(0);
});

test("a light shows the selected hour's stars, and follows the time", async ({
  page,
}) => {
  await openChart(page);
  await findSpot(page, "Brandon");
  const light = page.locator('[data-spot-id="brandon"]');
  const slider = timeSlider(page);
  // Through a few hours, day and night: the light's name says the hour the
  // playhead is on and its stars, its figure the same stars, and a dark
  // hour's light is dark.
  for (const at of [2, 5, 9, 16, 30]) {
    if (at >= sampleStrip.length) continue;
    await slider.fill(String(at));
    await expect(slider).toHaveValue(String(at));
    await expect(barWhen(page)).toHaveText(pillTime(sampleStrip[at].time));
    await expect(light).toHaveAttribute(
      "aria-label",
      new RegExp(`: ${clock(sampleStrip[at].time)} `),
    );
    const label = (await light.getAttribute("aria-label")) ?? "";
    const stars = / (\d) stars?/.exec(label)?.[1];
    if (!stars) {
      await expect(light).toHaveClass(/\bdark\b/);
      continue;
    }
    await expect(light.locator(".lt-n")).toHaveText(stars);
  }
});

test("a click just off a light's ring chooses it, and the nearest light wins", async ({
  page,
}) => {
  await openChart(page, 1440, 900, null);
  // In to a coast, where the spots are and stand apart. Read once the camera
  // rests, where the lights' buttons are placed.
  await openCounty(page, "Kerry");
  await page.waitForTimeout(300);
  await page.waitForFunction(
    () => !document.querySelector(".map-lights.is-moving"),
  );
  // A light with room round it, and a point a little way off its ring.
  const { id, x, y } = await page.evaluate(() => {
    const lights = [
      ...document.querySelectorAll<HTMLElement>(".spot-marker"),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.dataset.spotId!,
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
      };
    });
    // Clear of the round buttons and of the scrub bar over the chart's foot.
    const top =
      document.querySelector("[data-chart-tools]")!.getBoundingClientRect()
        .bottom + 40;
    const bottom =
      document.querySelector(".scrub")!.getBoundingClientRect().top - 40;
    const alone = lights.find(
      (l) =>
        l.x > 100 &&
        l.x < innerWidth - 100 &&
        l.y > top &&
        l.y < bottom &&
        lights.every((o) => o === l || Math.hypot(o.x - l.x, o.y - l.y) > 40),
    )!;
    return { id: alone.id, x: alone.x, y: alone.y + 13 };
  });
  expect(
    await page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x, y)
          ?.closest(".spot-marker")
          ?.getAttribute("data-spot-id"),
      [x, y],
    ),
  ).toBe(id);
  await page.mouse.click(x, y);
  await expect(page.locator(".spot-marker.sel")).toHaveAttribute(
    "data-spot-id",
    id,
  );
  await expect(page.locator(".pick-mark")).toHaveCount(0);
});

test("a light's wind and its name follow the rider's units", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("force5.prefs.v1", JSON.stringify({ units: "m/s" })),
  );
  await openChart(page, 1440, 900, null);
  const light = page.locator('[data-spot-id="brandon"]');
  const label = await light.getAttribute("aria-label");
  const said = / (\d+) metres per second/.exec(label ?? "");
  expect(said, label ?? "").not.toBeNull();
  expect(label).not.toContain("knots");
  // The figure beside the light is the same speed, in the same units.
  await expect(light.locator(".lt-lab i")).toHaveText(
    new RegExp(`^[NESW]+ ${said![1]}\\b`),
  );
});

test("only offshore is struck through; a learner's cross-offshore is too", async ({
  page,
}) => {
  await openChart(page);
  const slider = timeSlider(page);
  // An hour with a struck light and a cross-offshore one, if the sample has it.
  let found = -1;
  for (let at = 0; at < sampleStrip.length && found < 0; at++) {
    await slider.fill(String(at));
    if (
      (await page.locator(".spot-marker.xoff").count()) > 0 &&
      (await page.locator(".spot-marker.off").count()) > 0
    )
      found = at;
  }
  expect(found).toBeGreaterThanOrEqual(0);
  for (const label of await page
    .locator(".spot-marker.off")
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))))
    expect(label).toMatch(/, offshore$/);
  for (const label of await page
    .locator(".spot-marker.xoff")
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))))
    expect(label).toMatch(/cross-offshore$/);
  const crossOff = await page
    .locator(".spot-marker.xoff")
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.spotId));
  // A rider whose own stars take three off cross-offshore, as Settings
  // saves them: every cross-offshore hour is struck as well.
  await setRider(page, {
    custom: {
      version: 3,
      wind: { min: 11, sweetLow: 15, sweetHigh: 22, max: 35 },
      direction: { onshore: 0, crossOn: 0, cross: 0, crossOff: 3, offshore: 5 },
    },
  });
  await expect(page.locator(".spot-marker.xoff")).toHaveCount(0);
  for (const id of crossOff)
    await expect(page.locator(`[data-spot-id="${id}"]`)).toHaveClass(/\boff\b/);
});

test("switches the chart's model from the layers and keeps the hour", async ({
  page,
}) => {
  await chartModelStored(page, "harmonie");
  await openChart(page);
  const slider = timeSlider(page);
  // An hour inside HARMONIE's run, three after its first: today's morning
  // before it is ECMWF's steps (the ruling of 25 October 2026).
  const hour = String(
    sampleStrip.findIndex((column) => column.model === "harmonie") + 3,
  );
  await slider.fill(hour);
  await chooseChartModel(page, "icon-eu");
  await expectModel(page, "ICON-EU");
  await expect(page.locator(".map-model")).toContainText(manifest.modelName);
  await expect(slider).toHaveValue(hour);
  await chooseChartModel(page, "harmonie");
  await expectModel(page, "HARMONIE");
  await expect(page.locator(".map-model")).toContainText(harmonie.modelName);
  await expect(slider).toHaveValue(hour);
});

test("a failed or mislabelled model download leaves the old model on the map", async ({
  page,
}) => {
  // Every live manifest is read on load and cached for five minutes, so fail
  // the target from the start; the page still opens on HARMONIE, the chart's
  // model kept on this device.
  await chartModelStored(page, "harmonie");
  await page.route("**/weather/latest.json", (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await openChart(page);
  await chooseChartModel(page, "icon-eu");
  await expect(page.locator(".frame-status")).toContainText(
    "you are still seeing HARMONIE",
  );
  await expectModel(page, "HARMONIE");
  await page.unroute("**/weather/latest.json");
  await page.route("**/weather/latest.json", (route) =>
    route.fulfill({ json: harmonie }),
  );
  const mislabelled = page.waitForResponse("**/weather/latest.json");
  await chooseChartModel(page, "icon-eu");
  await mislabelled;
  await expect(page.locator(".frame-status")).toContainText(
    "you are still seeing HARMONIE",
  );
  await expectModel(page, "HARMONIE");
});

test("a model switch that fails or is cancelled cannot relabel what is drawn", async ({
  page,
}) => {
  const clock = Date.parse(harmonie.runTime) + 3600000;
  await page.clock.setFixedTime(new Date(clock));
  await chartModelStored(page, "harmonie");
  await openChart(page);
  await chooseChartModel(page, "icon-eu");
  await expectModel(page, "ICON-EU");
  // An hour whose HARMONIE frame nothing has fetched yet.
  const noon = stripAt(clock).findIndex(
    (c) => c.validTime === "2026-09-14T12:00:00Z",
  );
  await timeSlider(page).fill(String(noon));
  await expect(page.locator(".frame-status")).toHaveCount(0);
  // HARMONIE's tiles for that hour fail, so the switch cannot complete.
  const noonTiles = `**/weather/harmonie-*/t/*/*/*/${String(
    harmonie.frames.find(
      (f: { validTime: string }) => f.validTime === "2026-09-14T12:00:00Z",
    ).hour,
  ).padStart(3, "0")}.bin`;
  await page.route(noonTiles, (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await chooseChartModel(page, "harmonie");
  await expect(page.locator(".frame-status")).toContainText(
    "you are still seeing ICON-EU",
  );
  await expectModel(page, "ICON-EU");
  await page.unroute(noonTiles);
  await page.route(noonTiles, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.continue();
  });
  await chooseChartModel(page, "harmonie");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.waitForTimeout(1100);
  await expectModel(page, "ICON-EU");
  await expect(page.locator(".map-model")).toContainText("ICON-EU");
  await page.unroute(noonTiles);
  await chooseChartModel(page, "harmonie");
  await expectModel(page, "HARMONIE");
});

test("a missing frame keeps the map on its last good frame and offers a retry", async ({
  page,
}) => {
  // HARMONIE's frames, the chart's model kept on this device.
  await chartModelStored(page, "harmonie");
  await openChart(page);
  const slider = timeSlider(page);
  // A HARMONIE hour on the strip that is not the one already painted.
  const target = sampleStrip.findIndex(
    (c, at) =>
      at > 2 &&
      harmonie.frames.some(
        (f: { validTime: string }) => Date.parse(f.validTime) === c.time,
      ),
  );
  const broken = harmonie.frames.find(
    (f: { validTime: string }) =>
      Date.parse(f.validTime) === sampleStrip[target].time,
  );
  // Every tile of that hour: a frame is its tiles.
  const brokenTiles = `**/weather/${harmonie.base}t/*/*/*/${String(broken.hour).padStart(3, "0")}.bin`;
  await page.route(brokenTiles, (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await slider.fill(String(target));
  await expect(page.locator(".frame-status.is-error")).toBeVisible();
  // The scrub bar follows the reader to the hour they chose all the same.
  await expect(slider).toHaveValue(String(target));
  await expect(barWhen(page)).toHaveText(pillTime(sampleStrip[target].time));
  await page.unroute(brokenTiles);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".frame-status")).toHaveCount(0);
  await expect(slider).toHaveValue(String(target));
});

test("a missing snapshot says what a rider can do, and an expired one is labelled", async ({
  page,
}) => {
  // The chart on HARMONIE, kept on this device: with its snapshot missing the
  // map opens on ECMWF, and with ECMWF's missing too there is nothing to open.
  await chartModelStored(page, "harmonie");
  const missing = { status: 404, body: "Missing" };
  await page.route("**/weather/harmonie.json", (route) =>
    route.fulfill(missing),
  );
  await page.goto("/?map");
  await expect(page.locator(".map-model")).toContainText("ECMWF");
  await page.route("**/weather/ecmwf.json", (route) => route.fulfill(missing));
  await page.goto("/?map");
  const failure = page.getByRole("alert");
  await expect(failure).toContainText("We couldn’t load the forecast");
  await expect(failure).not.toContainText("npm");
  await expect(
    failure.getByRole("button", { name: "Try again" }),
  ).toBeVisible();
  // The site menu is still in reach, the way on to the rest of the site.
  await expect(page.getByRole("button", { name: "Site menu" })).toBeVisible();
  await page.unroute("**/weather/harmonie.json");
  await page.unroute("**/weather/ecmwf.json");
  await page.goto("/?map");
  await expect(page.locator(".map-model")).toHaveText(
    new RegExp(`^${harmonie.modelName}`),
  );
  await page.clock.install({ time: new Date("2030-01-01T12:00:00Z") });
  await page.goto("/?map");
  await expect(page.locator(".map-model")).toContainText("out of date");
  // The next model is a press away, not a hunt through a list.
  const instead = page.locator("[data-instead]");
  await expect(instead).toHaveText(/^Use /);
  const named = (await instead.textContent())!.replace("Use ", "");
  await instead.click();
  await expect(page.locator(".map-model")).toContainText(named, {
    timeout: 20000,
  });
});

test("reduced motion keeps the arrows still, and the time keys still work", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openChart(page);
  await page.waitForTimeout(500);
  const drawn = await page
    .locator(".particle-canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const data = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
      return count;
    });
  expect(drawn).toBe(0);
  const slider = timeSlider(page);
  await slider.focus();
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
});

for (const [how, answer] of [
  [
    "is down",
    (route: Route) => route.fulfill({ status: 503, body: "Unavailable" }),
  ],
  // Never answered: what a service that hangs looks like.
  ["hangs", () => {}],
] as const)
  test(`the wind, the spots and the scrub bar are there when the basemap ${how}`, async ({
    page,
  }) => {
    await page.route("https://tiles.openfreemap.org/**", answer);
    // A spot in the link: the chart opens on it with no basemap drawn.
    await page.goto("/?spot=brandon");
    await expect(page.locator(".spot-marker")).toHaveCount(149, {
      timeout: 15000,
    });
    await expect(page.locator(".particle-canvas")).toHaveAttribute(
      "data-wind",
      /wash|particles/,
    );
    await expect(page.locator(".map-loading")).toHaveCount(0);
    await expect(page.locator(".map-error")).toHaveCount(0);
    const bare = page.locator(".map-bare");
    await expect(bare).toBeVisible({ timeout: 15000 });
    await expect(bare.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page).toHaveURL(/[?&]spot=brandon$/);
    const slider = timeSlider(page);
    const start = Number(await slider.inputValue());
    await slider.focus();
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue(String(start + 1));
    await expect(barWhen(page)).toHaveText(
      pillTime(sampleStrip[start + 1].time),
    );
  });

test("round the chosen spot: a range ring, or a loupe at a true distance, kept as chosen", async ({
  page,
}) => {
  await openChart(page, 1440, 900, null);
  // No mark by default; the loupe, from the Layers sheet.
  await openFromMenu(page, "Layers");
  const loupe = layerTile(page, "Compass round your spot");
  await expect(loupe).toHaveAttribute("aria-checked", "false");
  await loupe.click();
  await closeLayers(page);
  await findSpot(page, "Dollymount");
  const map = page.locator(".map-canvas");
  const focus = page.locator(".map-focus");
  await expect(map).toHaveClass(/is-focus/);
  await expect(focus).toHaveAttribute("data-focus", "loupe");
  // The glass is a distance on the chart, flown in to fill the clear map:
  // zooming out once halves it.
  const rim = () =>
    page
      .locator(".map-focus .map-loupe-edge")
      .evaluate((el) => Math.round(el.getBoundingClientRect().width));
  /** The rim's width once the camera has stopped. */
  const steady = async () => {
    let last = -1;
    await expect
      .poll(
        async () => {
          const now = await rim();
          const same = now === last;
          last = now;
          return same;
        },
        { intervals: [400], timeout: 15000 },
      )
      .toBe(true);
    return last;
  };
  // The flight climbs out before it comes in: wait for it to arrive.
  await expect.poll(rim, { timeout: 15000 }).toBeGreaterThanOrEqual(300);
  const wide = await steady();
  expect(wide).toBeGreaterThanOrEqual(300);
  await zoomOutOnce(page);
  await expect.poll(rim).toBeLessThan(wide * 0.6);
  const further = await steady();
  expect(further / wide).toBeGreaterThan(0.45);
  expect(further / wide).toBeLessThan(0.55);

  // Kept for the next visit, which opens on the chart alone: at `/`, as the
  // reload of a chosen spot's own link (`/?spot=brandon`) opens on it.
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(chosenPlace(page)).toHaveCount(0);
  await openFromMenu(page, "Layers");
  await expect(loupe).toHaveAttribute("aria-checked", "true");
  // Back to no mark: the loupe pressed again.
  await loupe.click();
  await closeLayers(page);
  await findSpot(page, "Brandon");
  await expect(map).toHaveClass(/is-focus/);
  await expect(focus).toHaveAttribute("data-focus", "off");
  await expect(focus.locator(".map-loupe-rim")).toHaveCount(0);
});

/**
 * From now on, at every frame the chart moves in: how far the mark round the
 * spot (`mark`, a circle centred on it) stands from the spot's light, which
 * MapLibre moves in the frame it draws the chart.
 */
async function followMark(page: Page, id: string, mark: string) {
  await page.evaluate(
    ([id, mark]) => {
      const light = document.querySelector(
        `.spot-marker[data-spot-id="${id}"]`,
      )!;
      const centre = (el: Element) => {
        const r = el.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      };
      const gap = () => {
        const [lx, ly] = centre(light);
        const [mx, my] = centre(document.querySelector(mark)!);
        return [mx - lx, my - ly];
      };
      const w = window as unknown as { __gaps: number[][]; __rest: number[] };
      w.__rest = gap();
      w.__gaps = [];
      new MutationObserver(() => w.__gaps.push(gap())).observe(light, {
        attributes: true,
        attributeFilter: ["style"],
      });
    },
    [id, mark],
  );
}

test("the mark round a chosen spot moves with the chart, in the same frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [style, mark] of [["loupe", ".map-focus .map-loupe-edge"]]) {
    await page.addInitScript(
      (style) => localStorage.setItem("wingfoil.map.focus.v1", style),
      style,
    );
    await page.goto("/?spot=dollymount");
    await expect(page.locator(mark)).toHaveCount(1, { timeout: 30000 });
    // Flown in and at rest.
    await page.waitForTimeout(2500);
    await steadyFrames(page);
    await followMark(page, "dollymount", mark);
    // A drag from open chart, then a zoom out and in.
    const from = await page.evaluate(() => {
      for (let y = 150; y < 600; y += 37)
        for (let x = 200; x < 1200; x += 41)
          if (
            document
              .elementFromPoint(x, y)
              ?.classList.contains("maplibregl-canvas")
          )
            return { x, y };
      return null;
    });
    expect(from).not.toBeNull();
    // Five steps to the drag: each waits for a frame of the chart, on CI's
    // software renderer the whole map drawn and read back, and five frames
    // of a drag are as many readings as twenty.
    await page.mouse.move(from!.x, from!.y);
    await page.mouse.down();
    await page.mouse.move(from!.x - 160, from!.y - 90, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    // Out and in from the keys: the chart has no zoom buttons.
    await zoomOutOnce(page);
    await page.waitForTimeout(1200);
    await zoomInOnce(page);
    await page.waitForTimeout(1200);
    const { rest, gaps } = await page.evaluate(() => {
      const w = window as unknown as { __gaps: number[][]; __rest: number[] };
      return { rest: w.__rest, gaps: w.__gaps };
    });
    expect(gaps.length).toBeGreaterThan(5);
    const worst = Math.max(
      ...gaps.map(([x, y]) => Math.hypot(x - rest[0], y - rest[1])),
    );
    expect(worst, `${style}: px off the spot in a frame`).toBeLessThan(1);
  }
});

test("a link that names a spot opens the chart on it", async ({ page }) => {
  await page.goto("/?spot=keel");
  await expect(cardName(page)).toHaveText("Keel Beach", {
    timeout: 30000,
  });
  await expect(page.locator(".map-canvas")).toHaveClass(/is-focus/);
  await expect(page.locator('[data-spot-id="keel"]')).toHaveClass(/\bsel\b/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  void SAMPLE_CLOCK;
});

test("a light off the chart keeps its stars and wind in its name while a spot is open", async ({
  page,
}) => {
  await openChart(page, 1440, 900, null);
  const far = page.locator('[data-spot-id="dollymount"]');
  const summary =
    /^Dollymount, Dublin: \d\d:\d\d (dark|\d stars?), [NESW]+ \d+ knots/;
  await expect(far).toHaveAttribute("aria-label", summary);
  // Brandon's forecast flies the chart to Kerry, off Dollymount's square.
  await chooseSpot(page, "brandon");
  await expect(page.locator(".map-canvas")).toHaveClass(/is-focus/);
  await page.waitForTimeout(2000);
  await expect(far).toHaveAttribute("aria-label", summary);
  // And at another hour, from the same run.
  await timeSlider(page).fill("10");
  await expect(far).toHaveAttribute("aria-label", summary);
});

/*
 * A press on the chart (#109). With a panel or a menu open over it, it shuts
 * that and does nothing else. With nothing open and a spot or a point chosen,
 * it lets go of it, and its name in the scrub bar or its mark with it, and moves nothing; a light
 * still chooses its spot. Only with nothing chosen does it pick the
 * point under it.
 */
for (const device of [
  { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  {
    name: "tablet",
    use: {
      viewport: { width: 800, height: 852 },
      isMobile: true,
      hasTouch: true,
    },
  },
]) {
  test.describe(`a press on the chart, on a ${device.name}`, () => {
    test.use(device.use);
    const touch = "hasTouch" in device.use;
    const press = (page: Page, at: { x: number; y: number }) =>
      touch ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y);
    /**
     * Somewhere on the chart with no light and no box over it, `left` pixels
     * or more from the left edge: clear of the site menu's drawer, say.
     */
    const clear = async (page: Page, left = 40) => {
      const at = await page.evaluate((left) => {
        for (let y = 160; y < innerHeight - 80; y += 20)
          for (let x = left; x < innerWidth - 40; x += 20)
            if (
              document
                .elementFromPoint(x, y)
                ?.classList.contains("maplibregl-canvas")
            )
              return { x, y };
        return null;
      }, left);
      expect(at).not.toBeNull();
      return at!;
    };
    /** The middle of a light other than `not` with nothing over it, if any. */
    const lightAt = (page: Page, not: string) =>
      page.evaluate((not) => {
        for (const light of document.querySelectorAll<HTMLElement>(
          ".spot-marker",
        )) {
          const r = light.getBoundingClientRect();
          const x = r.x + r.width / 2;
          const y = r.y + r.height / 2;
          const id = light.dataset.spotId!;
          if (
            id !== not &&
            y > 160 &&
            document.elementFromPoint(x, y)?.closest(".spot-marker") === light
          )
            return { id, x, y };
        }
        return null;
      }, not);
    const aLight = async (page: Page, not: string) => {
      const at = await lightAt(page, not);
      expect(at).not.toBeNull();
      return at!;
    };
    /**
     * The dimmed map beside an open dialog, off its box: to its left, or
     * above it where it spans the width, as a phone's sheet does.
     */
    const backdrop = async (page: Page) => {
      const box = await page.locator("dialog[open]").boundingBox();
      expect(box).not.toBeNull();
      if (box!.x >= 8) return { x: box!.x / 2, y: box!.y + box!.height / 2 };
      expect(box!.y).toBeGreaterThanOrEqual(8);
      return { x: box!.x + box!.width / 2, y: box!.y / 2 };
    };
    /** A spot from a link, the chart flown to it and at rest. */
    const openOn = async (page: Page, id: string, name: string) => {
      await page.goto(`/?spot=${id}`);
      await expect(cardName(page)).toHaveText(name, { timeout: 30000 });
      await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
        timeout: 30000,
      });
      await steadyFrames(page);
      await page.waitForTimeout(2500);
    };

    if (touch) {
      // A finger on the screen, the suite's only tap on the chart: the
      // menu, the spot and the point in turn. The desktop's tests below go
      // through every case.
      test("a tap shuts the site menu and picks nothing, then lets go of the spot, then picks the point", async ({
        page,
      }) => {
        await openOn(page, "keel", "Keel Beach");
        const map = page.locator(".map-canvas");
        // The drawer leaves a strip of the dimmed map beside it: the tap
        // lands there.
        const menu = page.getByRole("button", { name: "Site menu" });
        await menu.click();
        await expect(
          page.getByRole("dialog", { name: "Site menu" }),
        ).toBeVisible();
        await page.waitForTimeout(500);
        await press(page, await backdrop(page));
        await expect(menu).toHaveAttribute("aria-expanded", "false");
        await page.waitForTimeout(800);
        await expect(cardName(page)).toHaveText("Keel Beach");
        await expect(page).toHaveURL(/\/\?spot=keel$/);
        await expect(map).toHaveClass(/is-focus/);
        await expect(page.locator(".pick-mark")).toHaveCount(0);
        // One tap lets go of Keel, its name in the scrub bar with it, and picks no point
        // where it was.
        const at = await clear(page);
        await press(page, at);
        await expect(map).not.toHaveClass(/is-focus/);
        await page.waitForTimeout(800);
        await expect(chosenPlace(page)).toHaveCount(0);
        await expect(page.locator(".pick-mark")).toHaveCount(0);
        // With nothing chosen, the next tap picks the point.
        await press(page, at);
        await expect(page.locator(".pick-mark")).toHaveCount(1);
        await expect(pickName(page)).not.toHaveText("");
      });
      return;
    }

    test("a press with a panel or a menu open shuts it, and picks and chooses nothing", async ({
      page,
    }) => {
      await openOn(page, "keel", "Keel Beach");
      const map = page.locator(".map-canvas");
      /** A moment past the tap's wait, and Keel as it was. */
      const unmoved = async () => {
        await page.waitForTimeout(800);
        await expect(cardName(page)).toHaveText("Keel Beach");
        await expect(page).toHaveURL(/\/\?spot=keel$/);
        await expect(map).toHaveClass(/is-focus/);
        await expect(page.locator(".pick-mark")).toHaveCount(0);
      };
      // Settings is modal: the press lands on the dimmed map round it.
      await openFromMenu(page, "Settings");
      await press(page, await backdrop(page));
      await expect(settingsDialog(page)).toHaveCount(0);
      await unmoved();
      // The menu's drawer stands at the left edge: the press lands on the
      // dimmed map beside it, found before it covers the chart.
      const menu = page.getByRole("button", { name: "Site menu" });
      const beside = await clear(page, 400);
      await menu.click();
      await expect(menu).toHaveAttribute("aria-expanded", "true");
      await expect(
        page.getByRole("dialog", { name: "Site menu" }),
      ).toBeVisible();
      await press(page, beside);
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      await unmoved();
      // The search's list of spots, as the reader types: the search opened
      // from its round button first.
      await page
        .locator("[data-chart-tools]")
        .getByRole("button", { name: "Search spots" })
        .click();
      await page.getByRole("combobox", { name: "Search spots" }).fill("Bran");
      await expect(page.locator("[data-spot-search-results]")).toBeVisible();
      await press(page, await clear(page));
      await expect(page.locator("[data-spot-search-results]")).toHaveCount(0);
      await unmoved();

      // With nothing chosen, the same: the panel shuts and no point is
      // picked, nor a light under the dimmed map round it.
      await page.goto("/?map");
      await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
        timeout: 30000,
      });
      await steadyFrames(page);
      const none = async () => {
        await page.waitForTimeout(800);
        await expect(chosenPlace(page)).toHaveCount(0);
        await expect(page.locator(".pick-mark")).toHaveCount(0);
        await expect(page.locator(".spot-marker.sel")).toHaveCount(0);
        await expect(page).toHaveURL(/\/\?map$/);
      };
      await openFromMenu(page, "Settings");
      await press(page, await backdrop(page));
      await expect(settingsDialog(page)).toHaveCount(0);
      await none();
      // Shut, the chart is the reader's again: a press picks its point.
      await press(page, await clear(page));
      await expect(page.locator(".pick-mark")).toHaveCount(1);
    });

    test("a press with a spot or a point chosen lets go of it rather than move it", async ({
      page,
    }) => {
      // A spot, a point and two lights chosen in turn, each after the frames
      // settle: on a shared CI runner it passed every step and ran out of the
      // default time on the last.
      test.slow();
      await openOn(page, "keel", "Keel Beach");
      const map = page.locator(".map-canvas");
      const keel = page.locator('[data-spot-id="keel"]');
      // A double click zooms, and lets go of nothing.
      const twice = await clear(page);
      await page.mouse.dblclick(twice.x, twice.y);
      await page.waitForTimeout(800);
      await expect(map).toHaveClass(/is-focus/);
      await steadyFrames(page);
      // One press lets go of Keel: the chart's focus goes, and its name
      // with it, and no point is picked where the press was.
      const at = await clear(page);
      await press(page, at);
      await expect(map).not.toHaveClass(/is-focus/);
      await page.waitForTimeout(800);
      await expect(chosenPlace(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/\?map$/);
      await expect(page.locator(".pick-mark")).toHaveCount(0);
      await expect(page.locator(".map-canvas.is-focus .lt.sel")).toHaveCount(0);

      // With nothing chosen, the next press picks the point.
      await press(page, at);
      await expect(page.locator(".pick-mark")).toHaveCount(1);
      await expect(map).toHaveClass(/is-focus/);
      await expect(keel).not.toHaveClass(/\bsel\b/);

      // And the point is let go of the same way, not moved to the next press.
      await steadyFrames(page);
      await page.waitForTimeout(1500);
      await press(page, await clear(page));
      await expect(map).not.toHaveClass(/is-focus/);
      await page.waitForTimeout(800);
      await expect(chosenPlace(page)).toHaveCount(0);
      await expect(page.locator(".pick-mark")).toHaveCount(0);

      // A light still chooses its spot, focused, at one press. Out a step
      // from the keys: the chart has no zoom buttons.
      await zoomOutOnce(page);
      await page.waitForTimeout(1000);
      const light = await aLight(page, "");
      await press(page, light);
      await expect(page).toHaveURL(new RegExp(`/\\?spot=${light.id}$`));
      await expect(map).toHaveClass(/is-focus/);
      await expect(page.locator(".pick-mark")).toHaveCount(0);
      // And another light, over the one chosen, at one press too.
      await steadyFrames(page);
      await page.waitForTimeout(2500);
      for (let i = 0; i < 6 && !(await lightAt(page, light.id)); i++) {
        await zoomOutOnce(page);
        await page.waitForTimeout(800);
      }
      const next = await aLight(page, light.id);
      await press(page, next);
      await expect(page).toHaveURL(new RegExp(`/\\?spot=${next.id}$`));
      await expect(map).toHaveClass(/is-focus/);
      await page.waitForTimeout(800);
      await expect(page).toHaveURL(new RegExp(`/\\?spot=${next.id}$`));
    });
  });
}

test("Escape shuts what is open over the chart first, then lets go of the chosen spot", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?spot=keel");
  const name = cardName(page);
  await expect(name).toHaveText("Keel Beach", { timeout: 30000 });
  const map = page.locator(".map-canvas");
  await expect(map).toHaveClass(/is-focus/, { timeout: 30000 });
  await openFromMenu(page, "Settings");
  await page.keyboard.press("Escape");
  await expect(settingsDialog(page)).toHaveCount(0);
  await expect(map).toHaveClass(/is-focus/);
  await expect(name).toHaveText("Keel Beach");
  const menu = page.getByRole("button", { name: "Site menu" });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(map).toHaveClass(/is-focus/);
  // The search's list goes with the words in it, and the field with the next.
  await page
    .locator("[data-chart-tools]")
    .getByRole("button", { name: "Search spots" })
    .click();
  const find = page.getByRole("combobox", { name: "Search spots" });
  await find.fill("Bran");
  await expect(page.locator("[data-spot-search-results]")).toBeVisible();
  await find.press("Escape");
  await expect(page.locator("[data-spot-search-results]")).toHaveCount(0);
  await find.press("Escape");
  // The field folds back into its round button.
  await expect(find).toBeHidden();
  await expect(map).toHaveClass(/is-focus/);
  // Nothing open: Escape lets go of the focus on Keel, and the scrub bar
  // names it no more; the link keeps it.
  await page.keyboard.press("Escape");
  await expect(map).not.toHaveClass(/is-focus/);
  await expect(chosenPlace(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?spot=keel$/);
});
