import {
  chartHour,
  chooseChartModel,
  closeLayers,
  closeSettings,
  expect,
  layerChoice,
  layersSheet,
  modelChoice,
  openChart,
  openLayers,
  openSetting,
  setChartTime,
  test,
  zoomOutOnce,
} from "./fixtures";
import { readSample } from "./sample";
import { SAMPLE_CLOCK, stripAt } from "./columns";

const ecmwf = readSample("ecmwf");

test("the chart opens on ECMWF, follows the strip's mixed cadence on a narrow screen, and hands HARMONIE over to it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 844 });
  const clock = Date.parse(ecmwf.runTime) + 14 * 3600000;
  await page.clock.setFixedTime(new Date(clock));
  await openChart(page);
  await openLayers(page);
  // The chart's own model, with nothing chosen: ECMWF.
  await expect(layerChoice(page, "Wind model")).toHaveValue("ecmwf");
  await closeLayers(page);
  const strip = stripAt(clock);
  // Hourly where HARMONIE reaches, ECMWF's own three- and six-hourly steps
  // after: the last day's hours are the last the forecast has.
  const steps = strip
    .slice(1)
    .map((c, i) => (c.time - strip[i].time) / 3600000)
    .filter((h) => h < 12);
  expect(Math.min(...steps)).toBe(1);
  expect(Math.max(...steps)).toBeGreaterThanOrEqual(3);
  const last = strip[strip.length - 1].time;
  await setChartTime(page, last);
  await expect(chartHour(page)).toHaveAttribute("max", String(last));
  // ECMWF reaches the end: nothing to offer, nothing failing.
  await expect(page.getByRole("button", { name: /on the map$/ })).toHaveCount(
    0,
  );
  await expect(page.locator(".frame-status.is-error")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    800,
  );
  // HARMONIE picked for the chart: it does not reach the hour, so the map
  // hands it to ECMWF, says so, and keeps HARMONIE as the chart's choice.
  await chooseChartModel(page, "harmonie");
  await expect(chartHour(page)).toHaveValue(String(last));
  await expect(page.locator(".particle-canvas")).not.toHaveClass(/is-blank/);
  await expect(page.getByRole("button", { name: /on the map$/ })).toHaveCount(
    0,
  );
  await openLayers(page);
  await expect(layerChoice(page, "Wind model")).toHaveValue("harmonie");
  await expect(
    layersSheet(page).locator('[data-layer-note="model"]'),
  ).toHaveText(/^ECMWF from \w{3} \d\d:\d\d$/);
  await closeLayers(page);
});

test("an unavailable or mislabelled ECMWF snapshot leaves the map as it was", async ({
  page,
}) => {
  let body: unknown = null;
  // No published blend either: its columns would still carry ECMWF's run, and
  // this is the strip built from the manifests the page could read.
  await page.route("**/weather/blend.json", (route) =>
    route.fulfill({ status: 404, body: "Not found" }),
  );
  await page.route("**/weather/ecmwf.json", (route) =>
    body
      ? route.fulfill({ json: body })
      : route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await openChart(page);
  // The chart's own model cannot be read: it opens on the rider's, HARMONIE,
  // and says it could not move to ECMWF.
  const status = page.locator(".frame-status.is-error");
  await expect(status).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Dismiss" }).click();
  for (const next of [null, { ...ecmwf, model: "wrong" }]) {
    body = next;
    await chooseChartModel(page, "ecmwf");
    await expect(status).toBeVisible();
    // Asked, not had: the chart's choice is back on the model drawn.
    await openLayers(page);
    await expect(layerChoice(page, "Wind model")).toHaveValue("harmonie");
    await closeLayers(page);
    await page.getByRole("button", { name: "Dismiss" }).click();
  }
  // The rider's model, which the stars rate, was never touched.
  await openSetting(page, "Forecast");
  await expect(modelChoice(page)).toHaveValue("harmonie");
  await closeSettings(page);
});

test("the Spot finder's map draws ECMWF whatever model the rider's stars use", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({ rider: { starsFrom: { model: "gfs" } } }),
    ),
  );
  const tiles = new Set<string>();
  page.on("request", (request) => {
    const found = /\/weather\/([a-z-]+?)-\d{10}-[^/]+\/t\//.exec(request.url());
    if (found) tiles.add(found[1]);
  });
  await page.goto("/");
  await expect(page.locator("[data-legend-source]")).toHaveText("ECMWF", {
    timeout: 30000,
  });
  await expect.poll(() => [...tiles]).toEqual(["ecmwf"]);
});

test("the chart pans out over the Atlantic as far as ECMWF reaches, and a smaller model there draws nothing, without failing", async ({
  page,
}) => {
  // A step out at a time by the keys, each drawn in software on a runner.
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openChart(page);
  // Out as far as the chart goes, then west as far as it goes, by the keys
  // the chart's canvas takes.
  for (let i = 0; i < 4; i++) {
    await zoomOutOnce(page);
    await page.waitForTimeout(400);
  }
  await page.locator(".maplibregl-canvas").focus();
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(150);
  }
  // The chart pans out over the open ocean: ECMWF's box reaches 80° W. The
  // centre the chart keeps for the spot finder says where it stands
  // (src/lastView.ts). Its edge used to stop at 30° W, and its centre at
  // about 14° W.
  const centreLon = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("wingfoil.map.centre.v1") ?? "{}")
          .lon as number,
    );
  await expect.poll(centreLon, { timeout: 10000 }).toBeLessThan(-25);
  await expect(page.locator(".frame-status.is-error")).toHaveCount(0);
  // HARMONIE out here: its box is behind the view, so it draws nothing in
  // most of it, and says nothing is wrong.
  await chooseChartModel(page, "harmonie");
  await page.waitForTimeout(1500);
  await expect(page.locator(".frame-status.is-error")).toHaveCount(0);
  expect(await centreLon()).toBeLessThan(-25);
});
