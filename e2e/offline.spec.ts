import { expect, test } from "@playwright/test";
import { SAMPLE_CLOCK } from "./columns";

/**
 * With no signal the site opens on the page kept on the device (public/sw.js,
 * shared/web/shell.ts), and says so. Not the suite's own `page`: a browser with
 * a route on it keeps nothing it reads, and the forecast is in what it kept.
 */
test("the site opens with no connection, and says whose forecast it is", async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await expect(page.locator("[data-offline]")).toHaveCount(0);
  // Kept once the page has settled: its HTML and the code it was drawn from.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const shell = await caches.open("wingfoil-shell-v1");
          return !!(await shell.match("/"));
        }),
      { timeout: 20000 },
    )
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[data-spot-finder]")).toBeVisible();
  await expect(page.locator("[data-offline]")).toContainText("No connection");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator("[data-offline]")).toHaveCount(0);
});
