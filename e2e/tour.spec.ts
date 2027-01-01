import { SAMPLE_CLOCK } from "./columns";
import { expect, openMenu, siteRow, test, type Page } from "./fixtures";

/**
 * The tour (src/Tour.tsx): each step is done on the site itself, and it goes
 * from the map to a spot's page and on to the chart. This build has no first
 * visits of its own (`VITE_LANDING_FIRST_VISIT=0`), so the offer's test says
 * that it is one.
 */
const card = (page: Page) => page.locator(".tour-card");
const at = (page: Page, step: string) =>
  expect(page.locator(".tour")).toHaveAttribute("data-step", step, {
    timeout: 30000,
  });
const next = (page: Page) =>
  card(page).getByRole("button", { name: "Next" }).click();

const firstVisit = (page: Page) =>
  page.addInitScript((now) => {
    localStorage.setItem("wingfoil.visited.v1", "1");
    localStorage.setItem("wingfoil.first-visit.v1", now);
  }, String(SAMPLE_CLOCK.getTime()));

test("a first visit is offered the tour once", async ({ page }) => {
  await firstVisit(page);
  await page.goto("/");
  await at(page, "offer");
  await card(page).getByRole("button", { name: "Not now" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-map-dock]")).toBeVisible({ timeout: 30000 });
  // Long enough for it to have come.
  await page.waitForTimeout(1000);
  await expect(card(page)).toHaveCount(0);
});

test("the tour is done on the site, from the map to the chart's layers", async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await firstVisit(page);
  await page.goto("/");
  await card(page).getByRole("button", { name: "Take the tour" }).click();
  await at(page, "zoom");
  await expect(card(page)).toContainText("1 of 9");
  await expect(page.locator(".tour-ring")).toBeVisible();

  // A zoom on a spot, by its light on the map: the list beside it follows.
  await expect(page.locator("[data-map-km]")).toHaveCount(1);
  const id = await page
    .locator("[data-spot-card]")
    .nth(1)
    .getAttribute("data-spot-card");
  const light = page.locator(`.workspace [data-spot-id="${id}"]`).first();
  const box = (await light.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(150);
  }
  await at(page, "spot");
  await page.locator("[data-spot-card]").first().getByRole("link").click();

  await at(page, "forecast");
  await next(page);
  await at(page, "hours");
  await next(page);
  await at(page, "social");
  await page.getByRole("tab", { name: /Social/ }).click();
  await at(page, "comments");
  await next(page);

  await at(page, "chart");
  await openMenu(page);
  await siteRow(page, "Chart").click();
  await at(page, "layers");
  await page.locator("[data-layers-button]").click();
  await at(page, "field");
  await page.locator('[data-field-picture="waves"]').click();
  await page
    .getByRole("dialog", { name: "Layers" })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await at(page, "end");
  await card(page).getByRole("button", { name: "Open Settings" }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("taken on the chart it asks for the Spot finder first, and Escape leaves it", async ({
  page,
}) => {
  await page.goto("/?map");
  await openMenu(page);
  await siteRow(page, "Take the tour").click();
  await at(page, "finder");
  // Escape shuts what is open before it leaves the tour.
  await openMenu(page);
  await page.keyboard.press("Escape");
  await at(page, "finder");
  await openMenu(page);
  await siteRow(page, "Spot finder").click();
  await at(page, "zoom");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("the list is a step of its own", async ({ page }) => {
    await page.goto("/?tour");
    await at(page, "zoom");
    await expect(card(page)).toContainText("1 of 10");
    await card(page).getByRole("button", { name: "Skip" }).tap();
    await at(page, "list");
    await page.locator("[data-view-switch]:visible").tap();
    await at(page, "spot");
    // Back to the map, and it asks for the list again.
    await page.locator("[data-view-switch]:visible").tap();
    await at(page, "list");
    await page.locator("[data-view-switch]:visible").tap();
    await page.locator("[data-spot-card]").first().getByRole("link").tap();
    await at(page, "forecast");
    // Scrolled down to the hours, as it says.
    await page
      .locator("[data-week-section]")
      .first()
      .evaluate((el) => el.scrollIntoView());
    await at(page, "hours");
  });
});
