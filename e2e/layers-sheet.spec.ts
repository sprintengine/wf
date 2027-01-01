import {
  chooseChartModel,
  closeLayers,
  expect,
  layerChoice,
  layersButton,
  layersSheet,
  layerTile,
  openChart,
  openLayers,
  openMenu,
  type Page,
  siteRow,
  test,
} from "./fixtures";

/**
 * The full chart is the chart alone (the owner's ruling of 2026-12-31): no
 * top bar, no spots, no search; two round buttons floating over the map, the
 * Layers and the site menu, and the time at its foot. Layers opens a sheet
 * (src/LayersSheet.tsx) with the map's colours, the chart's own wind and wave
 * models and the layers; the chart draws ECMWF unless another model is picked
 * there, and the stars keep the rider's model.
 */

const PREFS_KEY = "force5.prefs.v1";

const tools = (page: Page) => page.locator("[data-chart-tools]");
const menuButton = (page: Page) =>
  tools(page).getByRole("button", { name: "Site menu" });
const storedPrefs = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
    PREFS_KEY,
  );

async function chartAlone(page: Page, touch: number) {
  await openChart(page);
  // No top bar: the map is the whole window.
  await expect(page.locator("[data-top-bar]")).toBeHidden();
  const panel = (await page.locator(".map-panel").boundingBox())!;
  const view = page.viewportSize()!;
  expect(panel).toEqual({ x: 0, y: 0, width: view.width, height: view.height });
  // Two round buttons, a thumb's size, in the top right corner.
  await expect(tools(page).getByRole("button")).toHaveCount(2);
  const boxes = [];
  for (const button of [layersButton(page), menuButton(page)]) {
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(touch);
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
    expect(box.y).toBeLessThan(30);
    boxes.push(box);
  }
  const [layers, menu] = boxes;
  // No wordmark over the map: it is the menu's.
  await expect(
    tools(page).getByRole("img", { name: "wingfoil.ie" }),
  ).toHaveCount(0);
  expect(layers.x + layers.width).toBeLessThan(menu.x);
  expect(menu.x + menu.width).toBeGreaterThan(view.width - 30);
  expect(layers.y).toBeCloseTo(menu.y, 0);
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
  // No spots on it, and no search.
  await expect(page.locator(".spot-marker")).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Search spots" }),
  ).toHaveCount(0);
}

test("the full chart is the chart alone: two round buttons over it, and the time at its foot", async ({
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
  // row names itself: the only heading is the credits' at the foot.
  await expect(sheet.locator("h3")).toHaveText(["Where our data comes from"]);
  const group = (name: string) =>
    sheet.getByRole("group", { name, exact: true });
  await expect(group("Colour the sea by").getByRole("button")).toHaveText([
    "Off",
    "Wind",
    "Waves",
    "Weather",
    "Tide",
  ]);
  // Each is a small map with that field on it, in the page's theme alone.
  const maps = sheet.locator("[data-field-picture] img:visible");
  await expect(maps).toHaveCount(4);
  await expect
    .poll(() =>
      maps.evaluateAll((all) =>
        all.every((map) => (map as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
  const rows = sheet.locator("[data-layers-row]");
  const names = [
    /^Measured wind/,
    /^Currents/,
    /^Depths/,
    "Moving wind lines",
    /^Satellite photo/,
    /^Wind model/,
    "Zoom",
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
  await layerChoice(page, "Wind model").selectOption("harmonie");
  await expect(modelRow.locator("[data-choice-value]")).toHaveText("HARMONIE");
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
  await expect(rows.nth(6)).toContainText("Wave model");
  // The backdrop leaves the map unblurred.
  const backdrop = await sheet.evaluate((dialog) => {
    const style = getComputedStyle(dialog, "::backdrop");
    return [style.backgroundColor, style.backdropFilter];
  });
  expect(backdrop).toEqual(["rgba(0, 0, 0, 0)", "none"]);

  // The map's colours: Wind, with its key under them.
  await group("Colour the sea by")
    .getByRole("button", { name: "Wind" })
    .click();
  await expect(sheet.locator("[data-map-legend]")).toHaveAttribute(
    "data-map-legend",
    "wind",
  );
  // Off: no key.
  await group("Colour the sea by").getByRole("button", { name: "Off" }).click();
  await expect(sheet.locator("[data-map-legend]")).toHaveCount(0);
  // The layers: the particles on at first; each switches.
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await layerTile(page, "Measured wind").click();
  await expect(layerTile(page, "Measured wind")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  // The satellite: none, the high tide's or the low tide's.
  await expect(
    layerChoice(page, "Satellite photo").locator("option"),
  ).toHaveText(["Off", "High tide", "Low tide"]);
  await layerChoice(page, "Satellite photo").selectOption("low");
  await expect(
    rows.filter({ hasText: "Satellite photo" }).locator("[data-choice-value]"),
  ).toHaveText("Low tide");
  await layerChoice(page, "Satellite photo").selectOption("off");
  // A step of zoom, for a finger that cannot pinch: the map behind moves.
  const { x, y, width, height } = { x: 500, y: 300, width: 400, height: 400 };
  const look = () => page.screenshot({ clip: { x, y, width, height } });
  const before = await look();
  await group("Zoom").getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => (await look()).equals(before)).toBe(false);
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
  const drawn = async () => {
    await openLayers(page);
    const model = await layerChoice(page, "Wind model").inputValue();
    await closeLayers(page);
    return model;
  };
  expect(await drawn()).toBe("ecmwf");
  await chooseChartModel(page, "harmonie");
  await expect(page.locator(".frame-status")).toHaveCount(0);
  expect(await drawn()).toBe("harmonie");
  const prefs = await storedPrefs(page);
  expect(prefs.chartModel).toBe("harmonie");
  // The rider's model, which the stars rate, is untouched.
  expect(prefs.rider?.starsFrom ?? null).toBeNull();
  // Kept on the device.
  await page.reload();
  expect(await drawn()).toBe("harmonie");
});

test("the chart opens on its own model's manifest, the finder on ECMWF's", async ({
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
    .toBe("/weather/ecmwf.json");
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
