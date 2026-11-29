import {
  CHART_FIELD_KEY,
  expect,
  openFromMenu,
  setField,
  test,
  type Page,
} from "./fixtures";
import { readSample } from "./sample";

/**
 * The Waves field over the chart, from ECMWF Wave's frames: its 0.25° grid
 * over ECMWF's own box, 30°W to 2°E and 44 to 62°N, so the waves cover the
 * Atlantic the chart shows, not the sea round Ireland alone as Irish Shelf
 * SWAN's crop (11°W to 5°W) does. The e2e site's ECMWF Wave run is ECMWF's
 * sample cycle, three-hourly for two days, so the sample clock has frames
 * (scripts/sample-weather.mjs).
 */

const ECMWF_FRAMES = /\/weather\/ecmwf-wave-[^/]+\/frames\/\d{3}\.json$/;
const SWAN_FRAMES = /\/weather\/mi-swan-[^/]+\/frames\/\d{3}\.json$/;
const map = (page: Page) => page.locator(".map-canvas");

function watch(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (ECMWF_FRAMES.test(path) || SWAN_FRAMES.test(path)) asked.push(path);
  });
  return asked;
}

/** The chart zoomed right out, to ECMWF's whole box. */
async function openWideChart(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?map");
  await expect(page.locator("[data-chart-tools]")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".spot-marker").first()).toBeVisible({
    timeout: 30000,
  });
  const box = (await map(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(1500);
  return box;
}

test("the sample's ECMWF Wave run publishes frames far past SWAN's crop", () => {
  const ecmwf = readSample("ecmwf-wave");
  const swan = readSample("mi-swan");
  expect(ecmwf.frameVariables).toEqual(["swh"]);
  expect(ecmwf.frames.length).toBeGreaterThan(1);
  expect(ecmwf.grid.west).toBeLessThan(swan.grid.west - 15);
  expect(ecmwf.grid.north).toBeGreaterThan(swan.grid.north + 5);
});

test("Waves draws ECMWF's wave height out in the Atlantic, past SWAN's crop", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const asked = watch(page);
  // Plain to begin with: the chart opens on Wind.
  await page.addInitScript(
    (key) => localStorage.setItem(key, "none"),
    CHART_FIELD_KEY,
  );
  const box = await openWideChart(page);
  // The chart's west, out past 20°W at this zoom: SWAN's crop never reaches it.
  const west = {
    x: box.x + 4,
    y: box.y + box.height * 0.3,
    width: box.width * 0.15,
    height: box.height * 0.3,
  };
  const plain = await page.screenshot({ clip: west });
  await setField(page, "Waves", true);
  await expect(map(page)).toHaveAttribute("data-waves", /^2026-09-1/, {
    timeout: 20000,
  });
  await page.waitForTimeout(1500);
  const waves = await page.screenshot({ clip: west });
  expect(waves.equals(plain)).toBe(false);
  // ECMWF's frames are read, and none of SWAN's.
  expect(asked.some((path) => ECMWF_FRAMES.test(path))).toBe(true);
  expect(asked.filter((path) => SWAN_FRAMES.test(path))).toEqual([]);
  // Off again, the west is the plain chart once more.
  await setField(page, "Waves", false);
  await expect(map(page)).not.toHaveAttribute("data-waves", /./);
  await page.waitForTimeout(1000);
  expect((await page.screenshot({ clip: west })).equals(plain)).toBe(true);
  expect(errors).toEqual([]);
});

test("About the map names ECMWF as the wave model drawn", async ({ page }) => {
  await page.goto("/?map");
  await expect(page.locator("[data-chart-tools]")).toBeVisible({
    timeout: 30000,
  });
  await openFromMenu(page, "About the map");
  await page.getByRole("tab", { name: "Waves" }).click();
  const part = page.locator("#map-info-waves");
  await expect(part).toContainText("ECMWF");
  await expect(part).toContainText("30°W");
  await expect(part).not.toContainText("Irish Shelf SWAN");
});
