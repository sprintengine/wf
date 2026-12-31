import {
  allSpotRows,
  expect,
  saveSettings,
  test,
  type Page,
  openOnGraph,
  openSetting,
} from "./fixtures";
import { MODELS, withWaves } from "./waveFixtures";

/**
 * The spot page's week as two sections on the same hours, Wind and then
 * Waves, against the wave runs of e2e/waveFixtures.ts.
 */

const heading = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Brandon Bay", exact: true });

// Every row on, the wave models and the swells among them (they start off):
// these specs are about what the rows draw.
test.beforeEach(async ({ page }) => {
  await openOnGraph(page);
  await allSpotRows(page);
});

test("the week is a Wind section and a Waves section, on one clock", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const wind = page.locator('[data-week-section="wind"]');
  const waves = page.locator('[data-week-section="waves"]');
  await expect(wind.getByRole("heading", { name: "Wind" })).toBeVisible();
  await expect(waves.getByRole("heading", { name: "Waves" })).toBeVisible();
  // The wave faces are our own engine's, and it says what it works from.
  const credit = waves.locator("[data-face-credit]");
  await expect(credit).toContainText("Wave faces by Force 5, from Met Office");
  await expect(credit.getByRole("link")).toHaveAttribute(
    "href",
    /\/stars#force-5$/,
  );
  // No bar of readings over either on a desktop: the label says the hour.
  await expect(page.locator("[data-readout]")).toHaveCount(0);
  await expect(page.locator("[data-wave-readout]")).toHaveCount(0);
  // Waves have left the wind's bands for the waves'.
  await expect(wind.locator("[data-band-name]")).toHaveText([
    "Stars",
    "Wind",
    "Direction",
    "Models",
    "Sky",
    "Rain",
    "Tide",
    "Current",
  ]);
  await expect(waves.locator("[data-band-name]")).toHaveText([
    "Wave stars",
    "Waves",
    "Direction",
    "Period",
    "Models",
    "Swell 1",
    "Swell 2",
    "Wind sea",
  ]);
  // A line per wave model and the blend's, with no word of where runs end.
  const svg = page.locator("[data-wave-svg]");
  await expect(
    svg.locator('[data-band="wave-blend"] path[data-model]'),
  ).toHaveCount(4);
  await expect(
    svg.locator('[data-band="wave-blend"] path[data-blend]'),
  ).toHaveCount(1);
  await expect(svg).not.toContainText(/ ends|from here/);
  // The sea a bar an hour, as high as the whole sea: where the lead model
  // splits it, the swell below and the wind sea above, in their shares.
  const bars = svg.locator('[data-band="waves"] rect[data-wave-bar]');
  expect(await bars.count()).toBeGreaterThan(40);
  await expect(svg.locator('[data-band="waves"] path')).toHaveCount(0);
  const split = await svg.locator("[data-wave-bars] > g").evaluateAll((hours) =>
    hours.flatMap((g) => {
      const sea = g.querySelector("[data-wave-bar]")!;
      const swell = g.querySelector("[data-swell-bar]");
      return swell
        ? [
            {
              share: Number(sea.getAttribute("data-wave-split")),
              sea: Number(sea.getAttribute("height")),
              swell: Number(swell.getAttribute("height")),
            },
          ]
        : [];
    }),
  );
  expect(split.length).toBeGreaterThan(10);
  for (const hour of split) {
    expect(hour.swell).toBeLessThanOrEqual(hour.sea + 0.01);
    expect(hour.swell).toBeCloseTo(hour.sea * hour.share, 0);
  }
  expect(split.some((hour) => hour.share < 1)).toBe(true);
  // The global models are dashed, the fine ones not.
  const dash = (id: string) =>
    svg
      .locator(`path[data-model="${id}"]`)
      .evaluate((path) => path.getAttribute("stroke-dasharray"));
  expect(await dash("gfs-wave")).toBeTruthy();
  expect(await dash("mi-swan")).toBeNull();
  // The wind blend: each model, dashed where global, and the blend in ink.
  const windSvg = page.locator("[data-graph-svg]");
  await expect(
    windSvg.locator('[data-band="wind-blend"] path[data-blend]'),
  ).toHaveCount(1);
  expect(
    await windSvg
      .locator('path[data-model="ecmwf"]')
      .evaluate((path) => path.getAttribute("stroke-dasharray")),
  ).toBeTruthy();
  await page.locator('[data-disclosure="key"] summary').click();
  const legend = page.locator("[data-wave-models-legend]");
  for (const name of ["Met Office", "MI SWAN", "GFS-Wave", "ECMWF", "Blend"])
    await expect(legend).toContainText(name);
  expect(errors).toEqual([]);
});

test("one cursor reads one hour, whichever section the pointer is over", async ({
  page,
}) => {
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const windGraph = page.locator("[data-spot-graph]");
  await windGraph.scrollIntoViewIfNeeded();
  const windBox = (await windGraph.boundingBox())!;
  await page.mouse.move(windBox.x + windBox.width * 0.15, windBox.y + 213);
  const tag = page.locator("[data-cursor-tag]");
  await expect(tag).toHaveCount(1);
  const hour = await tag.textContent();

  const waveGraph = page.locator("[data-wave-graph]");
  await waveGraph.scrollIntoViewIfNeeded();
  const waveBox = (await waveGraph.boundingBox())!;
  await page.mouse.move(waveBox.x + waveBox.width * 0.4, waveBox.y + 223);
  // One cursor, on one hour, whichever section the pointer is over.
  await expect(tag).toHaveCount(1);
  expect(hour).toBeTruthy();
  const over = await tag.textContent();

  // A click holds the hour; the arrow keys step it.
  await page.mouse.click(waveBox.x + waveBox.width * 0.4, waveBox.y + 223);
  await page.mouse.move(waveBox.x + waveBox.width + 40, waveBox.y - 40);
  await expect(tag).toHaveText(over!);
  await waveGraph.focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag).not.toHaveText(over!);
});

test("Settings says feet or metres, and every wave height follows", async ({
  page,
}) => {
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  // Feet for everyone until asked otherwise.
  const waves = page.locator("[data-card-waves]");
  await expect(waves).toContainText(/( ft|under 1 ft)/);
  const svg = page.locator("[data-wave-svg]");
  await expect(svg).not.toContainText(/\d m/);
  await openSetting(page, "Units");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings
    .getByRole("combobox", { name: "Wave height", exact: true })
    .selectOption({ label: "Metres" });
  await saveSettings(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await expect(waves).toContainText(/\d\.\d m/);
  await expect(svg).toContainText(/\d m/);
});

test("the Waves card reads the chosen hour: the wave's face, the swell's height, period and way, and its wave stars by day", async ({
  page,
}) => {
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const waves = page.locator("[data-card-waves]");
  // Now is a night: the wave's face first, the swell it comes from under it,
  // and no wave stars, as the graph rates none.
  await expect(waves.locator('[data-card-figure="waves"]')).toHaveText(
    /^(\d+(–\d+)?|<1) ft face$/,
  );
  await expect(waves.locator('[data-card-line="waves"]')).toHaveText(
    /^(\d+|under 1) ft @ \d+ s swell · [NESW]{1,3}\b/,
  );
  await expect(waves.locator("[data-wave-stars]")).toHaveCount(0);
  // Midday on a day ahead: the wave stars, as pips.
  await page.locator('[data-day-card="2026-09-14"]').click();
  await expect(waves.locator("[data-wave-stars]")).toHaveAttribute(
    "data-wave-stars",
    /^[0-5]$/,
  );
});

test("with no wave blend published, each model's line and the leading model alone", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withWaves(page, { blend: false });
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const svg = page.locator("[data-wave-svg]");
  await expect(
    svg.locator('[data-band="wave-blend"] path[data-model]'),
  ).toHaveCount(4);
  await expect(svg.locator("path[data-blend]")).toHaveCount(0);
  expect(
    await svg.locator('[data-band="waves"] rect[data-wave-bar]').count(),
  ).toBeGreaterThan(40);
  await page.locator('[data-disclosure="key"] summary').click();
  await expect(page.locator("[data-wave-models-legend]")).not.toContainText(
    "Blend",
  );
  expect(errors).toEqual([]);
});

test("with no wave model at all, the page still reads", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const m of MODELS)
    await page.route(`**/weather/${m.id}.json`, (route) =>
      route.fulfill({ status: 404 }),
    );
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await expect(page.locator("[data-graph-svg]")).toBeVisible();
  await expect(page.locator('[data-week-section="waves"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a rider's own wave model leads the waves", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({ version: 3, spotHours: "graph", waveModel: "gfs-wave" }),
    ),
  );
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await page.locator('[data-disclosure="key"] summary').click();
  await expect(page.locator("[data-wave-legend]")).toContainText(
    "Wave height: GFS-Wave",
  );
});

test("a rider who picks the blends in Settings reads the wind and the waves from them", async ({
  page,
}) => {
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await openSetting(page, "Forecast");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings
    .getByRole("combobox", { name: "Model", exact: true })
    .selectOption({ label: "Blend" });
  await expect(settings.locator("[data-model-detail]")).toContainText(
    "An average of all the forecast models",
  );
  await settings.getByLabel("Wave model").selectOption("blend");
  await saveSettings(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await page.locator('[data-disclosure="key"] summary').click();
  // An hour every model reaches: the headline wind is the blend's.
  const graph = page.locator("[data-spot-graph]");
  await graph.scrollIntoViewIfNeeded();
  const box = (await graph.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + 150);
  const blendKey = page.locator(
    '[data-models-legend] [data-model-key="blend"] b',
  );
  await expect(blendKey).toHaveText(/\d+/);
  await expect(page.locator('[data-card-figure="wind"]')).toHaveText(
    new RegExp(`^${await blendKey.textContent()}\\b`),
  );
  // The waves likewise, where the blend is published.
  await expect(page.locator("[data-wave-legend]")).toContainText(
    "Wave height: an average of the forecast models",
  );
});

/** How far right a part of the waves' graph reaches, in the graph's own px. */
const reach = (page: Page, selector: string) =>
  page
    .locator("[data-wave-svg]")
    .locator(selector)
    .first()
    .evaluate((path: SVGGraphicsElement) => {
      const box = path.getBBox();
      return box.x + box.width;
    });

/** The middle of the sea's last bar: the last hour it has, in the graph's px. */
const lastBar = (page: Page) =>
  page
    .locator("[data-wave-svg] rect[data-wave-bar]")
    .last()
    .evaluate((bar: SVGGraphicsElement) => {
      const box = bar.getBBox();
      return box.x + box.width / 2;
    });

test("the headline, its range and the blend reach ECMWF's last step, six-hourly past +144 h", async ({
  page,
}) => {
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const svg = page.locator("[data-wave-svg]");
  await expect(svg.locator('path[data-model="ecmwf-wave"]')).toBeVisible();
  const end = await reach(page, 'path[data-model="ecmwf-wave"]');
  const gfs = await reach(page, 'path[data-model="gfs-wave"]');
  expect(end).toBeGreaterThan(gfs + 400);
  expect(await lastBar(page)).toBeCloseTo(end, -1);
  expect(await reach(page, "path[data-wave-spread]")).toBeCloseTo(end, -1);
  expect(await reach(page, "path[data-blend]")).toBeCloseTo(end, -1);
  // The figures at its steps alone.
  const lastFigures = await svg
    .locator('[data-band="wave-direction"] text')
    .evaluateAll((texts) =>
      (texts as SVGGraphicsElement[]).map((t) => t.getBBox().x).slice(-3),
    );
  expect(lastFigures[2] - lastFigures[1]).toBeCloseTo(
    lastFigures[1] - lastFigures[0],
    0,
  );
  expect(lastFigures[1] - lastFigures[0]).toBeGreaterThan(100);
});

test("a rider's ECMWF leads to its end: no flipping between its steps, and a value on every hour", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({
        version: 3,
        spotHours: "graph",
        waveModel: "ecmwf-wave",
      }),
    ),
  );
  // Over the prefs just written: the rows on again.
  await allSpotRows(page);
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const svg = page.locator("[data-wave-svg]");
  await expect(svg.locator('path[data-model="ecmwf-wave"]')).toBeVisible();
  const end = await reach(page, 'path[data-model="ecmwf-wave"]');
  expect(await lastBar(page)).toBeCloseTo(end, -1);
  await page.locator('[data-disclosure="key"] summary').click();
  await expect(page.locator("[data-wave-legend]")).toContainText(
    "Wave height: ECMWF Wave",
  );
  // Far along its six-hourly steps: the key reads it at every hour.
  const graph = page.locator("[data-wave-graph]");
  await graph.scrollIntoViewIfNeeded();
  await graph.evaluate((el) => (el.scrollLeft = el.scrollWidth * 0.75));
  const box = (await graph.boundingBox())!;
  const ecmwf = page.locator(
    '[data-wave-models-legend] [data-model-key="ecmwf-wave"] b',
  );
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(box.x + 300 + i * 28, box.y + 223);
    await expect(ecmwf).toHaveText(/\S/);
  }
});

test("with no GFS-Wave at the place, the waves carry on to ECMWF's last step", async ({
  page,
}) => {
  await withWaves(page, {
    without: ["met-office-wave", "ibi-wave", "gfs-wave"],
  });
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const svg = page.locator("[data-wave-svg]");
  await expect(svg.locator('path[data-model="ecmwf-wave"]')).toBeVisible();
  await expect(svg.locator("path[data-model]")).toHaveCount(2);
  const end = await reach(page, 'path[data-model="ecmwf-wave"]');
  expect(await lastBar(page)).toBeCloseTo(end, -1);
});

test("sheltered water has no Waves section, and its history says why", async ({
  page,
}) => {
  await page.goto("/spot/malahide-estuary");
  await expect(page.locator("[data-graph-svg]")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator('[data-week-section="waves"]')).toHaveCount(0);
  await expect(page.locator("[data-readout-sea]")).toHaveCount(0);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.locator("[data-climate-sheltered]")).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("each graph's tag says its own reading of the hour under the playhead", async ({
    page,
  }) => {
    await withWaves(page);
    await page.goto("/spot/brandon");
    await expect(heading(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator("[data-graph-svg]")).toBeVisible();
    await expect(page.locator("[data-readout]")).toHaveCount(0);
    // The wind on the wind's graph, the waves on the waves', never each other's.
    await expect(page.locator('[data-cursor-tag="wind"]')).toHaveText(
      /^Now · (★[0-5] · )?\d+( g\d+)? kn$/,
    );
    await expect(page.locator('[data-cursor-tag="waves"]')).toHaveText(
      /^Now · (★[0-5] · )?(\d+(–\d+)?|under 1) ft face$/,
    );
    // The hours scroll as one: dragging the waves moves the wind. After a
    // pause, as the graph leads that was moved last (now, as the page opens).
    await page.waitForTimeout(200);
    await page
      .locator("[data-wave-graph]")
      .evaluate((el) => (el.scrollLeft = 900));
    await expect
      .poll(() =>
        page.locator("[data-spot-graph]").evaluate((el) => el.scrollLeft),
      )
      .toBe(900);
  });

  test("on sheltered water there is no waves graph to read", async ({
    page,
  }) => {
    await page.goto("/spot/malahide-estuary");
    await expect(page.locator("[data-graph-svg]")).toBeVisible({
      timeout: 30000,
    });
    await expect(page.locator('[data-cursor-tag="waves"]')).toHaveCount(0);
    await expect(page.locator('[data-week-section="waves"]')).toHaveCount(0);
    await page.getByRole("button", { name: "History", exact: true }).click();
    await expect(page.locator("[data-climate-sheltered]")).toBeVisible();
  });
});

test("each graph holds what every model says at the hour, and the page holds still as the hour moves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await withWaves(page);
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const wind = page.locator('[data-model-bar="wind"]');
  const waves = page.locator('[data-model-bar="waves"]');
  await expect(wind.locator("[data-model-reading]")).toHaveCount(5);
  await expect(waves.locator("[data-model-reading]")).toHaveCount(5);
  const graph = page.locator("[data-spot-graph]");
  await graph.scrollIntoViewIfNeeded();
  const box = (await graph.boundingBox())!;
  const top = () =>
    graph.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const still = await top();
  const cardStars = page.locator("[data-card-waves] [data-wave-stars]");
  const starred = new Set<boolean>();
  for (let x = 10; x < box.width; x += 40) {
    await page.mouse.move(box.x + x, box.y + 60);
    starred.add((await cardStars.count()) > 0);
    expect(await top()).toBeCloseTo(still, 0);
  }
  // Hours with the wave stars and hours without: the two that differed.
  expect(starred.size).toBe(2);
  // The one marked is the card's own figure.
  const figure = await wind
    .locator("[data-on] [data-model-figure]")
    .textContent();
  await expect(page.locator('[data-card-figure="wind"]')).toHaveText(
    new RegExp(`^${figure}\\b`),
  );
  // Scrolled to the foot of the waves: theirs is held in view, at that hour.
  await page.locator("[data-wave-graph]").evaluate((el) => {
    const foot = el.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo(0, foot - 330);
  });
  await expect(waves).toBeInViewport({ ratio: 1 });
  await expect(wind).not.toBeInViewport();
  const under = (await page.locator("[data-when-bar]").boundingBox())!;
  expect((await waves.boundingBox())!.y).toBeCloseTo(
    under.y + under.height,
    -1,
  );
});
