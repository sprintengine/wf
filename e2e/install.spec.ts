import { SAMPLE_CLOCK } from "./columns";
import { expect, openMenu, test, type Page } from "./fixtures";

/**
 * Offering the site as an app on a phone (shared/web/InstallOffer.tsx): a card for a
 * rider who has been before, a row of the menu, and the steps where the browser
 * does not ask by itself.
 */
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: IPHONE,
});

const offer = (page: Page) => page.locator("[data-install-offer]:visible");
const sheet = (page: Page) => page.getByRole("dialog", { name: "Install app" });
const beenBefore = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("wingfoil.visited.v1", "1"));

test("a returning rider is offered it over the map, is shown how, and is not asked again", async ({
  page,
}) => {
  await beenBefore(page);
  await page.goto("/");
  await expect(offer(page)).toHaveCount(1, { timeout: 30000 });
  // Clear of the map's buttons over it.
  const card = (await offer(page).boundingBox())!;
  const tools = (await page.locator("[data-chart-tools]").boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(tools.y + tools.height);
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(390);

  await offer(page).getByRole("button", { name: "See how" }).tap();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page)).toContainText("Add to Home Screen");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(offer(page)).toHaveCount(0);

  await page.goto("/spot/brandon");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 30000,
  });
  await expect(offer(page)).toHaveCount(0);
  // The menu still has it, and its sheet opens once the menu has shut.
  await openMenu(page);
  await page.getByRole("button", { name: "Install app" }).tap();
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Site menu" })).toBeHidden();
});

test("a rider's first page does not ask", async ({ page }) => {
  await page.goto("/spot/brandon");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 30000,
  });
  await expect(offer(page)).toHaveCount(0);
});

test("a first visit is offered the tour, and not this", async ({ page }) => {
  await beenBefore(page);
  await page.addInitScript(
    (now) => localStorage.setItem("wingfoil.first-visit.v1", now),
    String(SAMPLE_CLOCK.getTime()),
  );
  await page.goto("/");
  await expect(page.locator('.tour[data-step="offer"]')).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Not now" }).tap();
  await page.reload();
  await expect(page.locator("[data-map-dock]")).toBeVisible({ timeout: 30000 });
  await expect(offer(page)).toHaveCount(0);
});
