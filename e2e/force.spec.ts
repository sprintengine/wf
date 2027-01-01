/**
 * Force (Beaufort) as the rider's wind unit: chosen in Settings, it is
 * the force wherever the wind is shown in the rider's units (a
 * point tapped on the chart; the spot page, written F4).
 */
import {
  chooseUnits,
  closeLayers,
  expect,
  layersSheet,
  openChart,
  openFromMenu,
  openLayers,
  openOnGraph,
  type Page,
  closeSettings,
  settingChoice,
  test,
} from "./fixtures";

async function inForce(page: Page) {
  await openChart(page);
  await openFromMenu(page, "Settings");
  await chooseUnits(page, "Force");
  await expect(settingChoice(page, "Wind speed")).toHaveValue("bft");
  await closeSettings(page);
}

test("in Force the chart's scale and a point tapped on it are in forces", async ({
  page,
}) => {
  await inForce(page);
  // The scale in Layers is in forces, on the same colours.
  await openLayers(page);
  const legend = layersSheet(page).locator("[data-map-legend]");
  await expect(legend.locator(".ml-unit")).toHaveText("Force");
  await expect(legend.locator(".ml-marks span")).toHaveText([
    "0",
    "3",
    "5",
    "7",
    "8",
  ]);
  await closeLayers(page);
  await page.mouse.click(850, 500);
  await expect(page.locator(".pick-mark")).toContainText(/Force \d{1,2} /, {
    timeout: 20000,
  });
});

test("in Force the spot page's figures are forces, written F4", async ({
  page,
}) => {
  // Before the settings are saved: a save writes every choice down.
  await openOnGraph(page);
  await inForce(page);
  await page.goto("/spot/brandon");
  // Now's wind, and the week's ranges, in forces; no knots anywhere.
  const now = page.locator("[data-card-wind]");
  await expect(now).toContainText(/F\d/, { timeout: 30000 });
  await expect(page.locator("[data-day-card]").nth(1)).toContainText(
    /F\d+–F\d+/,
  );
  await expect(now).not.toContainText(/\bkn\b/);
  // The graph's row names the unit once, its figures bare.
  await expect(
    page.locator('[data-week-section="wind"] [data-wind-figure]').first(),
  ).toHaveText(/^\d{1,2}/);
});
