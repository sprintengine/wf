import { SAMPLE_CLOCK } from "./columns";
import {
  expect,
  layersSheet,
  openFromMenu,
  openMenu,
  settingsPage,
  siteRow,
  test,
  type Page,
} from "./fixtures";

/**
 * The tour (src/Tour.tsx): the rider's own stars in Settings, a spot's page,
 * the chart and its layers. This build has no first visits of its own
 * (`VITE_LANDING_FIRST_VISIT=0`), so the offer's test says that it is one.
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

/** Next from step to step, and what the rider is taken to at each. */
async function walk(page: Page) {
  const ring = page.locator(".tour-ring");
  await at(page, "wind");
  await expect(card(page)).toContainText("1 of 7");
  await expect(settingsPage(page)).toBeVisible();
  await expect(ring).toBeVisible();
  await press(page, "Next");
  await at(page, "shore");
  await expect(page).toHaveURL(/\/settings#shore$/);
  await expect(ring).toBeVisible();
  await press(page, "Next");
  await at(page, "spot");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await expect(ring).toBeVisible();
  await press(page, "Next");
  await at(page, "view");
  await expect(page).toHaveURL(/\/spot\//);
  await expect(ring).toBeVisible();
  // What it is about can be used while it is there.
  await page
    .getByRole("button", { name: "Graph", exact: true })
    .first()
    .click();
  await press(page, "Next");
  await at(page, "social");
  await expect(page).toHaveURL(/#social$/);
  await press(page, "Next");
  await at(page, "chart");
  await expect(page).toHaveURL(/\/\?map$/);
  await press(page, "Next");
  await at(page, "layers");
  await expect(layersSheet(page)).toBeVisible();
  await press(page, "Done");
  await expect(card(page)).toHaveCount(0);
  await expect(layersSheet(page)).toHaveCount(0);
}

test("Next leads through the settings, a spot, the chart and its layers", async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await firstVisit(page);
  await page.goto("/");
  await press(page, "Take the tour");
  await walk(page);
  expect(errors).toEqual([]);
});

test("taken from the chart it follows a rider who goes ahead, and Escape leaves it", async ({
  page,
}) => {
  await page.goto("/?map");
  await openFromMenu(page, "Take the tour");
  await at(page, "wind");
  // Escape shuts what is open before it leaves the tour.
  await openMenu(page);
  await page.keyboard.press("Escape");
  await at(page, "wind");
  await openMenu(page);
  await siteRow(page, "Spot finder").click();
  await at(page, "spot");
  await page.locator("[data-spot-card]").first().getByRole("link").click();
  await at(page, "view");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("it leads through the same", async ({ page }) => {
    test.slow();
    await page.goto("/?tour");
    await walk(page);
  });
});
