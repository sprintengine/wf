import {
  chooseChartModel,
  chooseSpot,
  closeLayers,
  expect,
  layerTile,
  layersButton,
  layersSheet,
  openLayers,
  openMenu,
  scrubBar,
  siteRow,
  chosenPlace,
  stripRow,
  test,
  type Page,
  layerChoice,
} from "./fixtures";

/**
 * The full chart is the chart alone (the owner's ruling of 2026-11-28): no
 * top bar, three round buttons floating over the map (the search, the Layers
 * and the site menu), no List switch, no zoom buttons, no field chips and no
 * layers' rail. Layers opens a sheet (src/LayersSheet.tsx) with the map's
 * colours, the chart's own wind and wave models and the layers; the chart
 * draws ECMWF unless another model is picked there, and the stars keep the
 * rider's model. Its foot is the time alone, with now a red line.
 */

const PREFS_KEY = "force5.prefs.v1";

const tools = (page: Page) => page.locator("[data-chart-tools]");
const searchButton = (page: Page) =>
  tools(page).getByRole("button", { name: "Search spots" });
const menuButton = (page: Page) =>
  tools(page).getByRole("button", { name: "Site menu" });
const storedPrefs = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
    PREFS_KEY,
  );

async function openChart(page: Page) {
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(scrubBar(page)).toBeVisible({ timeout: 30000 });
}

async function chartAlone(page: Page, touch: number) {
  await openChart(page);
  // No top bar: the map is the whole window.
  await expect(page.locator("[data-top-bar]")).toBeHidden();
  const panel = (await page.locator(".map-panel").boundingBox())!;
  const view = page.viewportSize()!;
  expect(panel).toEqual({ x: 0, y: 0, width: view.width, height: view.height });
  // Three round buttons, a thumb's size, in the top corners.
  const buttons = [searchButton(page), layersButton(page), menuButton(page)];
  const boxes = [];
  for (const button of buttons) {
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(touch);
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
    expect(box.y).toBeLessThan(30);
    boxes.push(box);
  }
  const [search, layers, menu] = boxes;
  // The wordmark on its own pill at the top left, and the search beside it.
  const brand = (await tools(page)
    .getByRole("link", { name: "wingfoil.ie, the Spot finder" })
    .boundingBox())!;
  expect(brand.x).toBeLessThan(30);
  expect(brand.y).toBeLessThan(30);
  expect(search.x).toBeGreaterThanOrEqual(brand.x + brand.width);
  expect(search.x - (brand.x + brand.width)).toBeLessThan(30);
  // Layers beside the menu, the menu at the far right, all in one row.
  expect(layers.x + layers.width).toBeLessThan(menu.x);
  expect(menu.x + menu.width).toBeGreaterThan(view.width - 30);
  expect(layers.y).toBeCloseTo(menu.y, 0);
  expect(search.y).toBeCloseTo(menu.y, 0);
  // None of what the chart had over it before.
  for (const name of ["Zoom in", "Zoom out", "Back to the list"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  await expect(page.locator("[data-view-switch]:visible")).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Map layer, one at a time" }),
  ).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Layers" })).toHaveCount(0);
  // The foot is the time alone: no lane of spots with stars, no count.
  await expect(scrubBar(page)).not.toContainText("spots have stars");
  await expect(scrubBar(page).locator("[data-spot-bars]")).toHaveCount(0);
  // Now is a red line on it, not a dot.
  const now = scrubBar(page).locator("[data-now]");
  await expect(now).toBeAttached();
  expect(
    await now.evaluate((line) => getComputedStyle(line).backgroundColor),
  ).toMatch(/^rgb\((2\d\d), (\d+), (\d+)\)$/);
}

test("the full chart is the chart alone: the wordmark and three round buttons over it, and the time at its foot", async ({
  page,
}) => {
  await chartAlone(page, 40);
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  test("the chart alone on a phone, each button a thumb's size, and Layers a sheet from the foot", async ({
    page,
  }) => {
    await chartAlone(page, 44);
    await layersButton(page).click();
    const sheet = layersSheet(page);
    await expect(sheet).toBeVisible();
    // Once it has risen into place.
    await expect
      .poll(async () => {
        const box = (await sheet.boundingBox())!;
        return [box.x, box.width, Math.round(box.y + box.height)];
      })
      .toEqual([0, 390, 844]);
    await closeLayers(page);
    // A spot tapped: the scrub bar names it and shows its forecast under
    // the hours. The chart has no peek over the foot, and no week under it.
    await chooseSpot(page, "brandon");
    await expect(chosenPlace(page)).toBeVisible();
    await expect(chosenPlace(page)).toContainText("Brandon");
    await expect(stripRow(page, "wind")).toBeVisible();
    await expect(page.locator("[data-spot-peek]")).toHaveCount(0);
    const table = (await stripRow(page, "wind").boundingBox())!;
    const foot = (await scrubBar(page).boundingBox())!;
    expect(table.y).toBeGreaterThanOrEqual(foot.y);
    expect(table.y + table.height).toBeLessThanOrEqual(foot.y + foot.height);
  });
});

test("Layers is a sheet of the map's colours, the chart's models and its layers, the map in sight behind it", async ({
  page,
}) => {
  // A good deal switched, and the page read again: more than the default.
  test.slow();
  await openChart(page);
  await layersButton(page).click();
  const sheet = layersSheet(page);
  await expect(sheet).toBeVisible();
  // On a desktop it stands at the top right, under its button.
  const box = (await sheet.boundingBox())!;
  const button = (await layersButton(page).boundingBox())!;
  expect(box.y).toBeGreaterThan(button.y + button.height);
  expect(box.x + box.width).toBeGreaterThan(1440 - 40);
  // The map's colours across its head, then a row for each thing else. A
  // row names itself: the one heading is over what riders put on the map.
  await expect(sheet.locator("h3")).toHaveText(["Show on the map"]);
  const group = (name: string) =>
    sheet.getByRole("group", { name, exact: true });
  await expect(group("Colour the sea by").getByRole("button")).toHaveText([
    "Off",
    "Wind",
    "Waves",
    "Weather",
    "Tide",
  ]);
  // Each is a picture of its colours, four of them over its name.
  await expect(
    sheet.locator('[data-field-picture="wind"] i').first(),
  ).toBeVisible();
  await expect(sheet.locator("[data-field-picture] i")).toHaveCount(16);
  const rows = sheet.locator("[data-layers-row]");
  const names = [
    /^Measured wind/,
    /^Currents/,
    /^Depths/,
    "Moving wind lines",
    "Compass round your spot",
    /^Satellite photo/,
    /^Wind model/,
    "Zoom",
    /^Activities/,
    /^Events/,
    /^Lost and found/,
  ];
  await expect(rows).toHaveText(names);
  // Each row's control is at its right, and all of them end on one line.
  const ends = await rows.evaluateAll((all) =>
    all.map((row) =>
      Math.round(row.lastElementChild!.getBoundingClientRect().right),
    ),
  );
  expect(new Set(ends).size).toBe(1);
  // The wind model, a list of the chart's four.
  await expect(layerChoice(page, "Wind model").locator("option")).toHaveText([
    "ECMWF",
    "HARMONIE",
    "ICON-EU",
    "GFS",
  ]);
  await expect(layerChoice(page, "Wind model")).toHaveValue("ecmwf");
  const modelRow = sheet.locator('[data-layers-row="model"]');
  // The stars' model is said only where it is not the chart's.
  await expect(modelRow).toContainText("Your stars use HARMONIE");
  await layerChoice(page, "Wind model").selectOption("harmonie");
  await expect(modelRow.locator("[data-choice-value]")).toHaveText("HARMONIE");
  await expect(modelRow).not.toContainText("Your stars");
  await layerChoice(page, "Wind model").selectOption("ecmwf");
  // The wave model is the Waves colours' alone: no row for it without them.
  await expect(layerChoice(page, "Wave model")).toHaveCount(0);
  await group("Colour the sea by")
    .getByRole("button", { name: "Waves" })
    .click();
  await expect(layerChoice(page, "Wave model").locator("option")).toHaveText([
    "ECMWF",
    "Irish Shelf SWAN",
  ]);
  await expect(rows.nth(7)).toContainText("Wave model");
  // The backdrop leaves the map unblurred.
  const backdrop = await sheet.evaluate((dialog) => {
    const style = getComputedStyle(dialog, "::backdrop");
    return [style.backgroundColor, style.backdropFilter];
  });
  expect(backdrop).toEqual(["rgba(0, 0, 0, 0)", "none"]);

  // The map's colours: Wind, with its legend over the foot.
  await group("Colour the sea by")
    .getByRole("button", { name: "Wind" })
    .click();
  await expect(page.locator(".chart-legend [data-map-legend]")).toHaveAttribute(
    "data-map-legend",
    "wind",
  );
  // Off: no legend.
  await group("Colour the sea by").getByRole("button", { name: "Off" }).click();
  await expect(page.locator(".chart-legend")).toHaveCount(0);
  // The layers: the particles on at first, the loupe off; each switches.
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await layerTile(page, "Measured wind").click();
  await expect(layerTile(page, "Measured wind")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const loupe = layerTile(page, "Compass round your spot");
  await loupe.click();
  await expect(loupe).toHaveAttribute("aria-checked", "true");
  await loupe.click();
  // The satellite: none, the high tide's or the low tide's.
  await expect(
    layerChoice(page, "Satellite photo").locator("option"),
  ).toHaveText(["Off", "High tide", "Low tide"]);
  await layerChoice(page, "Satellite photo").selectOption("low");
  await expect(
    rows.filter({ hasText: "Satellite photo" }).locator("[data-choice-value]"),
  ).toHaveText("Low tide");
  await layerChoice(page, "Satellite photo").selectOption("off");
  // A step of zoom, for a finger that cannot pinch: the map behind moves,
  // two lights further apart once it rests.
  const apart = () =>
    page.evaluate(() => {
      const at = (id: string) =>
        document
          .querySelector(`.spot-marker[data-spot-id="${id}"]`)!
          .getBoundingClientRect();
      const [a, b] = [at("brandon"), at("dollymount")];
      return Math.hypot(a.x - b.x, a.y - b.y);
    });
  const before = await apart();
  await group("Zoom").getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(apart).toBeGreaterThan(before * 1.5);
  // Escape shuts it, and the focus goes back to its button.
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(layersButton(page)).toBeFocused();
  // What was switched is kept.
  await page.reload();
  await openLayers(page);
  await expect(layerTile(page, "Measured wind")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(
    group("Colour the sea by").getByRole("button", { name: "Off" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("the chart draws ECMWF; a model picked in Layers is the chart's alone, and the stars keep the rider's", async ({
  page,
}) => {
  await openChart(page);
  const label = page.locator("[data-map-model]");
  await expect(label).toContainText("ECMWF");
  // The model's name is the list of the chart's models itself: a model
  // picked there is drawn, and the Layers never open.
  const picker = page.getByRole("combobox", {
    name: "Forecast model for the map",
  });
  await expect(picker).toHaveValue("ecmwf");
  // The list lies over the name, so a press on the name lands on it.
  const [name, list] = await Promise.all([
    label.boundingBox(),
    picker.boundingBox(),
  ]);
  expect(list!.x).toBeLessThanOrEqual(name!.x);
  expect(list!.y).toBeLessThanOrEqual(name!.y);
  expect(list!.x + list!.width).toBeGreaterThanOrEqual(name!.x + name!.width);
  expect(list!.y + list!.height).toBeGreaterThanOrEqual(name!.y + name!.height);
  await picker.selectOption("icon-eu");
  await expect(label).toContainText("ICON-EU", { timeout: 30000 });
  await expect(layersSheet(page)).toHaveCount(0);
  expect((await storedPrefs(page)).chartModel).toBe("icon-eu");
  // The Layers' own choice of the model says the same, and changes it too.
  await chooseChartModel(page, "harmonie");
  await expect(picker).toHaveValue("harmonie");
  await expect(label).toContainText("HARMONIE", { timeout: 30000 });
  const prefs = await storedPrefs(page);
  expect(prefs.chartModel).toBe("harmonie");
  // The rider's model, which the stars rate, is untouched.
  expect(prefs.rider?.starsFrom ?? null).toBeNull();
  // Back on ECMWF, and kept on the device.
  await chooseChartModel(page, "ecmwf");
  await expect(label).toContainText("ECMWF", { timeout: 30000 });
  await page.reload();
  await expect(label).toContainText("ECMWF", { timeout: 30000 });
});

test("the chart opens on its own model's manifest, the finder on the rider's", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/weather\/[a-z-]+\.json$/.test(path)) asked.push(path);
  });
  await openChart(page);
  // The page's first manifest, before the others are swept: the chart's.
  expect(asked[0]).toBe("/weather/ecmwf.json");
  asked.length = 0;
  await page.goto("/");
  await expect(page.locator("[data-top-bar]")).toBeVisible();
  await expect
    .poll(() =>
      asked.find((path) => /\/(harmonie|ecmwf|icon-eu|gfs)\.json$/.test(path)),
    )
    .toBe("/weather/harmonie.json");
});

test("the search opens from its round button into a field, and a spot found is flown to and chosen", async ({
  page,
}) => {
  await openChart(page);
  const field = page.locator("[data-chart-tools] [data-spot-search-field]");
  await expect(field).toBeHidden();
  await searchButton(page).click();
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("brandon");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/[?&]spot=brandon(&|$)/);
  await expect(field).toBeHidden();
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  // "/" opens it too, from anywhere on the chart.
  await page.locator("body").press("/");
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toBeHidden();
});

test("the site menu is the way back to the finder, and there the top bar is back", async ({
  page,
}) => {
  await openChart(page);
  await openMenu(page);
  await siteRow(page, "Spot finder").click();
  // The chart shrinks back beside the list first.
  await expect(page.locator("[data-chart-tools]")).toHaveCount(0, {
    timeout: 15000,
  });
  await expect(page.locator("[data-top-bar]")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
