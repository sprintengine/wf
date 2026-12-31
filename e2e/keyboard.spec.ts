import {
  chartHour,
  chartWhen,
  expect,
  layersButton,
  openChart,
  test,
} from "./fixtures";

/**
 * The page from the keys alone (#222). The first stop is a skip link, out of
 * sight until it has the focus, to what the page is for: the list, or on the
 * full chart its time. The lights on the finder's map are one stop
 * (force5/src/lights.ts): with a stop a light, the forecast lay a hundred and
 * fifty presses of Tab from the top.
 */

test("on the chart the first stop skips to the time, then come Layers and the menu", async ({
  page,
}) => {
  await openChart(page);
  // Out of sight until the keys come to it, and then the first stop.
  const skip = page.locator("[data-skip-link]");
  await expect(skip).toHaveText("Skip to the time");
  expect((await skip.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(chartHour(page)).toBeFocused();
  // And the arrows step it from there.
  await page.keyboard.press("ArrowRight");
  await expect(chartWhen(page)).toHaveText("23:00");
  // From the top, Layers is the first stop after it, and the menu the next.
  await page.reload();
  await expect(chartHour(page)).toBeVisible({ timeout: 30000 });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(layersButton(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Site menu" })).toBeFocused();
});

test("beside the list, the first stop skips to the spots and the chart's lights are one stop", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".map-panel .spot-marker").first()).toBeAttached({
    timeout: 30000,
  });
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-skip-link]")).toHaveText(
    "Skip to the spots",
  );
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-finder-list]")).toBeFocused();
  expect(await page.locator(".spot-marker").count()).toBeGreaterThan(1);
  await expect(page.locator('.spot-marker[tabindex="0"]')).toHaveCount(1);
});
