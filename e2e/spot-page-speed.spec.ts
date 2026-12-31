import { expect, openOnGraph, test, type Page } from "./fixtures";
import { withWaves } from "./waveFixtures";

/**
 * Opening a spot is quick: over the map without a page load, from one spot to
 * another in place, and on a return visit from the last forecast the browser
 * kept (spot/web/savedForecast.ts).
 */

/** Marks the document: a page load would lose it. */
const mark = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dataset.kept = "1";
  });
const kept = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.kept === "1");

test("a card in the finder opens its spot over the map, and Back is the list as it was", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-spot-card]").first();
  await card.waitFor({ timeout: 30000 });
  const id = await card.getAttribute("data-spot-card");
  await mark(page);
  await card.locator("[data-card-picture]").click();
  await expect(page).toHaveURL(new RegExp(`/spot/${id}$`));
  await expect(page.locator("[data-week-section]").first()).toBeVisible({
    timeout: 20000,
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(card).toBeVisible();
  expect(await kept(page)).toBe(true);
});

test("the search on a spot's page opens the next spot in its place, and Back the one before", async ({
  page,
}) => {
  await page.goto("/spot/brandon");
  const name = page.getByRole("heading", { level: 1 });
  await expect(page.locator("[data-week-section]").first()).toBeVisible({
    timeout: 20000,
  });
  const first = await name.textContent();
  await mark(page);
  const search = page.getByRole("combobox");
  await search.fill("Keel");
  await page.getByRole("option", { name: /Keel/ }).first().click();
  await expect(page).toHaveURL(/\/spot\/keel/);
  await expect(name).toContainText("Keel");
  await page.goBack();
  await expect(name).toHaveText(first!);
  expect(await kept(page)).toBe(true);
});

test("a second visit shows the kept forecast before the new one is read", async ({
  page,
}) => {
  await page.goto("/spot/brandon");
  await expect(
    page.locator("[data-card-weather] [data-card-line]"),
  ).toContainText(/\S/, { timeout: 20000 });
  await page.waitForTimeout(500);
  // From here on no forecast answers.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/weather\//, async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(page.locator("[data-week-section]").first()).toBeVisible();
  release();
});

test("the wind is shown while the waves and the weather are still on their way", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/weather\/[^/]*(wave|weather|swan)[^/]*\//, async (r) => {
    await held;
    await r.continue();
  });
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-week-section]").first()).toBeVisible({
    timeout: 20000,
  });
  const weather = page.locator("[data-card-weather]");
  await expect(weather).not.toContainText("No weather forecast");
  await expect(weather).not.toContainText("°");
  release();
  await expect(weather).toContainText("°");
});

test("a spot's page reads its own part of each run, and the whole square only when it cannot", async ({
  page,
}) => {
  const squares: string[] = [];
  const parts: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    // The currents are read as the map reads them, by the square.
    if (/\/weather\/(?!currents-).+\/spots\/\w+\.json$/.test(pathname))
      squares.push(pathname);
    if (pathname.endsWith(".pack")) parts.push(pathname);
  });
  const weather = page.locator("[data-card-weather] [data-card-line]");
  await page.goto("/spot/brandon");
  await expect(weather).toContainText(/\S/, { timeout: 20000 });
  expect(parts.length).toBeGreaterThan(5);
  expect(squares).toEqual([]);

  // Without its parts, another spot's page from the squares.
  await page.route("**/packs/*.pack", (route) => route.abort());
  await page.goto("/spot/keel");
  await expect(weather).toContainText(/\S/, { timeout: 20000 });
  expect(squares.length).toBeGreaterThan(5);
});

test("the hours stay where the rider moved them when the waves come in after the wind", async ({
  page,
}) => {
  await openOnGraph(page);
  await withWaves(page);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(
    /\/weather\/[^/]*(wave|weather|swan)[^/]*\//,
    async (route) => {
      await held;
      await route.fallback();
    },
  );
  await page.goto("/spot/brandon");
  const wind = page.locator("[data-spot-graph]");
  await expect(wind).toBeVisible({ timeout: 20000 });
  await expect(page.locator("[data-wave-graph]")).toHaveCount(0);
  await wind.hover();
  await page.mouse.wheel(700, 0);
  const left = () => wind.evaluate((el) => el.scrollLeft);
  await expect.poll(left).toBeGreaterThan(600);
  const moved = await left();
  release();
  const waves = page.locator("[data-wave-graph]");
  await expect(waves).toBeVisible({ timeout: 20000 });
  await expect.poll(() => waves.evaluate((el) => el.scrollLeft)).toBe(moved);
  expect(await left()).toBe(moved);
});
