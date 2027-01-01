import { SAMPLE_CLOCK } from "./columns";
import {
  expect,
  openMenu,
  settingsPage,
  siteRow,
  test,
  type Page,
} from "./fixtures";

/**
 * The tour (src/Tour.tsx): the finder's list and its stars, the rider's own
 * wind in Settings, and the way to a spot's page. This build has no first
 * visits of its own (`VITE_LANDING_FIRST_VISIT=0`), so the offer's test says
 * that it is one.
 */
const card = (page: Page) => page.locator(".tour-card");
const at = (page: Page, step: string) =>
  expect(page.locator(".tour")).toHaveAttribute("data-step", step, {
    timeout: 30000,
  });
const press = (page: Page, name: string) =>
  card(page).getByRole("button", { name, exact: true }).click();

const firstVisit = (page: Page) =>
  page.addInitScript((now) => {
    localStorage.setItem("wingfoil.visited.v1", "1");
    localStorage.setItem("wingfoil.first-visit.v1", now);
  }, String(SAMPLE_CLOCK.getTime()));

test("a first visit is offered the tour once", async ({ page }) => {
  await firstVisit(page);
  await page.goto("/");
  await at(page, "offer");
  await press(page, "Not now");
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-map-dock]")).toBeVisible({ timeout: 30000 });
  // Long enough for it to have come.
  await page.waitForTimeout(1000);
  await expect(card(page)).toHaveCount(0);
});

test("the tour goes from the list to the rider's own wind, and on to a spot", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await firstVisit(page);
  await page.goto("/");
  await press(page, "Take the tour");
  await at(page, "list");
  await expect(card(page)).toContainText("1 of 4");
  await press(page, "Next");
  await at(page, "stars");
  await expect(page.locator(".tour-ring")).toBeVisible();

  await press(page, "Set my wind");
  await at(page, "wind");
  await expect(settingsPage(page)).toBeVisible();
  await expect(page.locator(".tour-ring")).toBeVisible();
  await press(page, "Done");
  await at(page, "spot");
  await expect(settingsPage(page)).toHaveCount(0);

  await page.locator("[data-spot-card]").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/spot\//);
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("taken on the chart it opens the Spot finder, and Escape leaves it", async ({
  page,
}) => {
  await page.goto("/?map");
  await openMenu(page);
  await siteRow(page, "Take the tour").click();
  await at(page, "list");
  // Escape shuts what is open before it leaves the tour.
  await openMenu(page);
  await page.keyboard.press("Escape");
  await at(page, "list");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("the list is opened for them, and the wind can be left for later", async ({
    page,
  }) => {
    await page.goto("/?tour");
    await at(page, "list");
    await expect(page.locator(".tour-ring")).toBeVisible();
    await press(page, "Show the list");
    await at(page, "stars");
    // Back to the map, and it asks for the list again.
    await page.locator("[data-view-switch]:visible").tap();
    await at(page, "list");
    await page.locator("[data-view-switch]:visible").tap();
    await at(page, "stars");
    await press(page, "Not now");
    await at(page, "spot");
    await page.locator("[data-spot-card]").first().getByRole("link").tap();
    await expect(page).toHaveURL(/\/spot\//);
    await expect(card(page)).toHaveCount(0);
  });
});
