import { expect, test, type Page } from "./fixtures";
import { withWaves } from "./waveFixtures";

/**
 * The spot page as it opens: one day, large (spot/web/report/DayGraph.tsx),
 * under the days and the chosen hour's card. The days on one timeline are
 * spot-page.spec.ts's.
 */

const open = async (page: Page, day?: string) => {
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-day-graph]")).toBeVisible({
    timeout: 30000,
  });
  if (day) await page.locator(`[data-day-card="${day}"]`).click();
};
const hour = (page: Page, name: RegExp) =>
  page.getByRole("group", { name: "Hours" }).getByRole("button", { name });

test("opens on one day, its rows named in words, an hour to a column", async ({
  page,
}) => {
  await withWaves(page);
  await open(page, "2026-09-14");
  await expect(page.getByRole("heading", { name: "Monday 14" })).toBeVisible();
  await expect(page.getByText(/^Light from \d{2}:\d{2} to/)).toBeVisible();
  for (const name of ["Stars", "Wind", "Gusts", "Blowing to", "Weather"])
    await expect(
      page.locator("[data-day-row]", { hasText: name }).first(),
    ).toBeVisible();
  // A press on an hour is the page's hour: the card over it reads it.
  await hour(page, /^15:00/).click();
  await expect(page.locator("[data-hour-when]")).toHaveText("Monday, 15:00");
  const wind = await page
    .locator('[data-day-hour][aria-pressed="true"]')
    .getAttribute("aria-label");
  const kn = wind!.match(/(\d+) knots/)![1];
  await expect(page.locator('[data-card-figure="wind"]')).toHaveText(
    new RegExp(`^${kn}\\b`),
  );
  // And the arrow keys go on from it, one hour at a time. (A press leaves no
  // focus behind it: ui/useClickLeavesNoRing.ts.)
  await hour(page, /^15:00/).focus();
  await page.keyboard.press("ArrowRight");
  await expect(hour(page, /^16:00/)).toBeFocused();
  await expect(page.locator("[data-hour-when]")).toHaveText("Monday, 16:00");
});

test("a row is added under the day, and stays on the next visit", async ({
  page,
}) => {
  await withWaves(page);
  await open(page, "2026-09-14");
  await expect(page.locator('[data-day-row="rain"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Rain", exact: true }).click();
  await expect(page.locator('[data-day-row="rain"]')).toBeVisible();
  await open(page, "2026-09-14");
  await expect(page.locator('[data-day-row="rain"]')).toBeVisible();
  await page.getByRole("button", { name: "Compare models" }).click();
  await expect(page.locator('[data-day-row^="model-"]')).not.toHaveCount(0);
});

test("the way the hours are shown stays as the rider left it", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Three days" }).click();
  await expect(page.locator("[data-graph-svg]").first()).toBeVisible();
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-graph-svg]").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator("[data-day-graph]")).toHaveCount(0);
});

test("on a phone the hours scroll beside their names, and nothing else does", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "2026-09-14");
  const graph = page.locator("[data-day-graph]");
  await hour(page, /^09:00/).click();
  const names = page.locator('[data-day-row="wind"]');
  const before = (await names.boundingBox())!.x;
  await graph.evaluate((el) => (el.scrollLeft = 200));
  expect((await names.boundingBox())!.x).toBeCloseTo(before, 0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
