/**
 * Force (Beaufort) as the rider's wind unit: chosen in Settings, it is
 * the force wherever the wind is shown in the rider's units (a chosen
 * spot's card on the chart, written F4; the loupe's foot box, the old
 * charts' glyph and the force; the spot page), and a scale stays in knots.
 */
import {
  chooseSpot,
  spotCard,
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

test("in Force a chosen spot's card reads the force and the loupe draws its glyph", async ({
  page,
}) => {
  await inForce(page);
  await chooseSpot(page, "brandon");
  // The card's wind at the hour, on its wind line, is a force, F0 to F12;
  // no knots.
  const card = spotCard(page);
  const wind = card.locator('[data-peek-line="wind"]');
  await expect(wind).toContainText(/F\d{1,2}(?!\d)/, {
    timeout: 30000,
  });
  const force = Number(/F(\d{1,2})/.exec((await wind.textContent())!)![1]);
  expect(force).toBeGreaterThanOrEqual(0);
  expect(force).toBeLessThanOrEqual(12);
  await expect(card).not.toContainText(/\d ?kn\b/);

  // The loupe's foot box: the compass point, then the glyph and the force.
  const reading = page.locator(".map-loupe-reading.is-force");
  await expect(reading).toBeVisible({ timeout: 30000 });
  await expect(reading).toHaveText(/^[NESW]{1,3} \d+( g\d+)?$/);
  await expect(page.locator(".map-loupe-glyph").first()).toBeVisible();

  // Kept on reload.
  await page.reload();
  await chooseSpot(page, "brandon");
  await expect(spotCard(page).locator('[data-peek-line="wind"]')).toContainText(
    /F\d{1,2}(?!\d)/,
    {
      timeout: 30000,
    },
  );
});

test("in Force the spot page's figures are forces, written F4", async ({
  page,
}) => {
  await inForce(page);
  await page.goto("/spot/brandon");
  // Now's wind, and the week's ranges, in forces; no knots anywhere.
  const now = page.locator("[data-card-wind]");
  await expect(now).toContainText(/F\d/, { timeout: 30000 });
  await expect(page.locator("[data-day-card]").nth(1)).toContainText(
    /F\d+–F\d+/,
  );
  await expect(now).not.toContainText(/\bkn\b/);
});
