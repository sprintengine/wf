/**
 * Force (Beaufort) as the rider's wind unit: chosen in Settings, it is
 * the force wherever the wind is shown in the rider's units (a chosen
 * spot's card on the chart, written F4; the loupe's foot box, the old
 * charts' glyph and the force; the spot page), and a scale stays in knots.
 */
import {
  openSpotDays,
  chooseSpot,
  chosenPlace,
  stripRow,
  saveSettings,
  chooseUnits,
  settingChoice,
  expect,
  openFromMenu,
  test,
  type Page,
} from "./fixtures";

async function inForce(page: Page) {
  // The loupe round the spot, so it has a foot box.
  await page.addInitScript(() =>
    localStorage.setItem("wingfoil.map.focus.v1", "loupe"),
  );
  await page.goto("/?map");
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await openFromMenu(page, "Settings");
  await chooseUnits(page, "Force");
  await expect(settingChoice(page, "Wind speed")).toHaveValue("bft");
  await saveSettings(page);
}

test("in Force a chosen spot's forecast in the scrub bar reads forces and the loupe draws its glyph", async ({
  page,
}) => {
  await inForce(page);
  // The map's scale is in forces too, on the same colours.
  await expect(page.locator(".chart-legend .ml-unit")).toHaveText("Force");
  await expect(page.locator(".chart-legend .ml-marks span")).toHaveText([
    "0",
    "3",
    "5",
    "7",
    "8",
  ]);
  await chooseSpot(page, "brandon");
  // The scrub bar names the spot, and every figure in its wind row is a
  // force, F0 to F12, with no bare knots among them.
  await expect(chosenPlace(page)).toContainText("Brandon Bay", {
    timeout: 30000,
  });
  const wind = stripRow(page, "wind").locator(".st-cell");
  await expect(wind.first()).toHaveText(/^F\d{1,2}$/, { timeout: 30000 });
  const figures = await wind.allTextContents();
  expect(figures.length).toBeGreaterThan(3);
  for (const figure of figures) {
    expect(figure).toMatch(/^F\d{1,2}$/);
    expect(Number(figure.slice(1))).toBeLessThanOrEqual(12);
  }

  // The loupe's foot box: the compass point, then the glyph and the force.
  const reading = page.locator(".map-loupe-reading.is-force");
  await expect(reading).toBeVisible({ timeout: 30000 });
  await expect(reading).toHaveText(/^[NESW]{1,3} \d+( g\d+)?$/);
  await expect(page.locator(".map-loupe-glyph").first()).toBeVisible();

  // Kept on reload.
  await page.reload();
  await chooseSpot(page, "brandon");
  await expect(stripRow(page, "wind").locator(".st-cell").first()).toHaveText(
    /^F\d{1,2}$/,
    { timeout: 30000 },
  );
});

test("in Force the spot page's figures are forces, written F4", async ({
  page,
}) => {
  // Before the settings are saved: a save writes every choice down.
  await openSpotDays(page);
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
