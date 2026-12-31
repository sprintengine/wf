import type { Route } from "@playwright/test";
import {
  chartHour,
  chartModelStored,
  chartTime,
  chooseChartModel,
  closeLayers,
  expect,
  layerChoice,
  layersSheet,
  openChart,
  openFromMenu,
  openLayers,
  rememberSpot,
  setChartTime,
  setLayer,
  setRider,
  settingsDialog,
  steadyFrames,
  test,
  type Page,
} from "./fixtures";
import { sampleStrip } from "./columns";
import { readSample } from "./sample";
import { readFileSync } from "node:fs";

/**
 * The bathymetry's versioned path on the data host (chartStyle.ts, written by
 * scripts/foildepth/publish.py); the e2e site serves it from public-data/.
 */
const BATHY_PATH = /BATHY_PATH = "([^"]+)"/.exec(
  readFileSync("force5/src/chartStyle.ts", "utf8"),
)![1];
const harmonie = readSample("harmonie");

/** Which model the chart's Layers say it draws, by its name there. */
async function expectModel(page: Page, name: string) {
  await openLayers(page);
  await expect(
    layerChoice(page, "Wind model").locator("option:checked"),
  ).toHaveText(name);
  await closeLayers(page);
}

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

test("switches the chart's model from the layers and keeps the hour", async ({
  page,
}) => {
  await chartModelStored(page, "harmonie");
  await openChart(page);
  // An hour inside HARMONIE's run, three after its first: today's morning
  // before it is ECMWF's steps (the ruling of 25 October 2026).
  const hour =
    sampleStrip[
      sampleStrip.findIndex((column) => column.model === "harmonie") + 3
    ].time;
  await setChartTime(page, hour);
  await chooseChartModel(page, "icon-eu");
  await expectModel(page, "ICON-EU");
  await expect(chartHour(page)).toHaveValue(String(hour));
  await chooseChartModel(page, "harmonie");
  await expectModel(page, "HARMONIE");
  await expect(chartHour(page)).toHaveValue(String(hour));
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
  await setChartTime(page, Date.parse("2026-09-14T12:00:00Z"));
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
  const time = sampleStrip[target].time;
  await setChartTime(page, time);
  await expect(page.locator(".frame-status.is-error")).toBeVisible();
  // The time follows the reader to the hour they chose all the same.
  await expect(chartHour(page)).toHaveValue(String(time));
  await page.unroute(brokenTiles);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".frame-status")).toHaveCount(0);
  await expect(chartHour(page)).toHaveValue(String(time));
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
  await openChart(page);
  await openLayers(page);
  await expect(
    layersSheet(page).locator('[data-layer-note="model"]'),
  ).toHaveText("Showing ECMWF");
  await closeLayers(page);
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
  await openChart(page);
  await expectModel(page, "HARMONIE");
  await page.clock.install({ time: new Date("2030-01-01T12:00:00Z") });
  await page.goto("/?map");
  await expect(page.locator(".frame-status")).toContainText("out of date", {
    timeout: 30000,
  });
  // The next model is a press away, not a hunt through a list.
  const instead = page.locator("[data-instead]");
  await expect(instead).toHaveText(/^Use /);
  const named = (await instead.textContent())!.replace("Use ", "");
  await instead.click();
  await expectModel(page, named);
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
  const at = Number(await chartHour(page).inputValue());
  await chartHour(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(chartHour(page)).toHaveValue(String(at + 3600000));
});

for (const [how, answer] of [
  [
    "is down",
    (route: Route) => route.fulfill({ status: 503, body: "Unavailable" }),
  ],
  // Never answered: what a service that hangs looks like.
  ["hangs", () => {}],
] as const)
  test(`the wind and the time are there when the basemap ${how}`, async ({
    page,
  }) => {
    await page.route("https://tiles.openfreemap.org/**", answer);
    await page.goto("/?map");
    await expect(chartTime(page)).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".particle-canvas")).toHaveAttribute(
      "data-wind",
      /wash|particles/,
    );
    await expect(page.locator(".map-loading")).toHaveCount(0);
    await expect(page.locator(".map-error")).toHaveCount(0);
    const bare = page.locator(".map-bare");
    await expect(bare).toBeVisible({ timeout: 15000 });
    await expect(bare.getByRole("button", { name: "Try again" })).toBeVisible();
    const start = Number(await chartHour(page).inputValue());
    await chartHour(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(chartHour(page)).toHaveValue(String(start + 3600000));
  });
/*
 * A press on the chart (#109). With a panel or a menu open over it, it shuts
 * that and does nothing else. With a point marked, it lets go of it. Only with
 * nothing open and nothing marked does it mark the point under it.
 */
for (const device of [
  { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  {
    name: "phone",
    use: {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    },
  },
])
  test.describe(`a press on the chart, on a ${device.name}`, () => {
    test.use(device.use);
    test("shuts what is open and marks nothing, then marks a point, then lets it go", async ({
      page,
    }) => {
      const touch = "hasTouch" in device.use;
      const press = (x: number, y: number) =>
        touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      await openChart(page);
      const mark = page.locator(".pick-mark");
      const { width, height } = page.viewportSize()!;
      // The dimmed map beside the menu's drawer.
      const menu = page.getByRole("button", { name: "Site menu" });
      await menu.click();
      const drawer = page.getByRole("dialog", { name: "Site menu" });
      await expect(drawer).toBeVisible();
      await page.waitForTimeout(500);
      await press((await drawer.boundingBox())!.x / 2, height / 2);
      await expect(drawer).toHaveCount(0);
      await page.waitForTimeout(800);
      await expect(mark).toHaveCount(0);
      // The map over or beside Settings.
      await openFromMenu(page, "Settings");
      await page.waitForTimeout(500);
      const box = (await settingsDialog(page).boundingBox())!;
      if (box.x >= 8 || box.y >= 8) {
        await press(
          box.x >= 8 ? box.x / 2 : width / 2,
          box.x >= 8 ? height / 2 : box.y / 2,
        );
      } else await page.keyboard.press("Escape");
      await expect(settingsDialog(page)).toHaveCount(0);
      await page.waitForTimeout(800);
      await expect(mark).toHaveCount(0);
      // Nothing open: the point under the press, and then no point.
      await press(width / 2, height / 2);
      await expect(mark).toHaveCount(1);
      await page.waitForTimeout(800);
      await press(width / 2 - 60, height / 2 - 120);
      await expect(mark).toHaveCount(0);
    });
  });

test("a double click zooms in and marks nothing", async ({ page }) => {
  await openChart(page);
  await page.mouse.dblclick(850, 500);
  await page.waitForTimeout(1200);
  await expect(page.locator(".pick-mark")).toHaveCount(0);
});

test("Escape shuts what is open over the chart first, then lets go of the point", async ({
  page,
}) => {
  await openChart(page);
  await page.mouse.click(850, 500);
  const mark = page.locator(".pick-mark");
  await expect(mark).toHaveCount(1);
  await openFromMenu(page, "Settings");
  await page.keyboard.press("Escape");
  await expect(settingsDialog(page)).toHaveCount(0);
  await expect(mark).toHaveCount(1);
  await openLayers(page);
  await page.keyboard.press("Escape");
  await expect(layersSheet(page)).toHaveCount(0);
  await expect(mark).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(mark).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?map$/);
});

/** The hour on the finder's own time picker. */
const finderHour = (page: Page) => page.locator("[data-hour-track]");

test("on the finder's map a light's wind follows the rider's units", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("force5.prefs.v1", JSON.stringify({ units: "m/s" })),
  );
  await rememberSpot(page, "brandon");
  await page.goto("/");
  const light = page.locator('.spot-marker[data-spot-id="brandon"]');
  await expect(light).toHaveAttribute("aria-label", / \d+ metres per second/, {
    timeout: 30000,
  });
  await expect(light).not.toHaveAttribute("aria-label", /knots/);
});

test("only offshore is struck through; a learner's cross-offshore is too", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  const labels = (kind: string) =>
    page
      .locator(`.spot-marker.${kind}`)
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  // An hour with a struck light and a cross-offshore one.
  await finderHour(page).focus();
  await expect
    .poll(
      async () => {
        if ((await labels("xoff")).length && (await labels("off")).length)
          return true;
        await page.keyboard.press("ArrowRight");
        return false;
      },
      { timeout: 30000 },
    )
    .toBe(true);
  for (const label of await labels("off")) expect(label).toMatch(/, offshore$/);
  for (const label of await labels("xoff"))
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
