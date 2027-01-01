import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "./fixtures";
import { openDay } from "./spotTable";
import { SAMPLE_CLOCK } from "./columns";

/**
 * Met Éireann's warnings on the site (force5/src/warnings.ts): the spot page's
 * notice cards and its rows, for a warning of each level at Brandon Bay, and
 * nothing from a file too old to trust. The warnings file is routed in, as the tides are in
 * spot-page.spec.ts: `public/marine` is ingest output, never part of the e2e
 * site. SAMPLE_CLOCK is 21:00 UTC on 13 Sept, so tomorrow is daylight.
 *
 * WARNING_SHOTS=<dir> also saves a screenshot of each view there.
 */

const HOUR = 3600000;
const clock = SAMPLE_CLOCK.getTime();
const at = (hours: number) => new Date(clock + hours * HOUR).toISOString();
/** Tomorrow, 14 Sept, at an hour UTC. */
const tomorrow = (hour: number) => at(3 + hour);

const warning = (fields: Record<string, unknown>) => ({
  id: 1,
  type: "Wind",
  severity: "Moderate",
  certainty: "Likely",
  status: "Warning",
  issued: at(-10),
  updated: at(-10),
  description:
    "<p>Southwest winds veering westerly will reach gale force 8 or higher at times.&nbsp;</p><ul><li>Large coastal waves</li></ul>",
  ...fields,
});

const WARNINGS = [
  warning({
    capId: "test.yellow",
    type: "small-craft",
    level: "yellow",
    headline: "Small Craft warning for all coasts of Ireland",
    onset: tomorrow(8),
    expiry: tomorrow(11),
    regions: ["EI816", "EI817", "EI818"],
  }),
  warning({
    capId: "test.orange",
    level: "orange",
    severity: "Severe",
    headline: "Status Orange - Wind warning for Kerry",
    onset: tomorrow(12),
    expiry: tomorrow(15),
    regions: ["EI11"],
  }),
  warning({
    capId: "test.red",
    type: "Violent Storm",
    level: "red",
    severity: "Extreme",
    headline:
      "Status Red - Marine Violent Storm warning from Valentia to Loop Head",
    onset: at(27 + 10),
    expiry: at(27 + 13),
    regions: ["EI817"],
  }),
];

const file = (runTime: string) => ({
  schemaVersion: 1,
  kind: "warnings",
  model: "warnings",
  run: runTime.slice(0, 13).replace(/[-T]/g, ""),
  runTime,
  generatedAt: runTime.replace(":00.000Z", ":25.000Z"),
  sourceUrl: "https://www.met.ie/Open_Data/json/warning_ALL.json",
  attribution: "Weather warnings from Met Éireann (met.ie), CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  warnings: WARNINGS,
});

/** The file as the hourly job left it: read at :25 of the hour before the clock. */
const fresh = () =>
  file(new Date(clock - HOUR).toISOString().slice(0, 14) + "00:00.000Z");

async function withWarnings(page: Page, body: unknown) {
  await page.route("**/marine/warnings.json", (route) =>
    route.fulfill({ json: body }),
  );
}

async function shot(page: Page, name: string) {
  const dir = process.env.WARNING_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
}

const heading = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Brandon Bay", exact: true });

/** The row of an hour on the spot page, by its instant. */
const row = (page: Page, iso: string) =>
  page.locator(`tr[data-hour="${new Date(iso).toISOString()}"]`);

test("a spot page lists its warnings, and orange and red stand in for the stars", async ({
  page,
}) => {
  await withWarnings(page, fresh());
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });

  // The two that take the stars are over the forecast, where they are read
  // before it; the other is under it.
  const taking = page.locator('[data-notices="taking"]');
  await expect(taking.getByRole("heading", { name: "Warnings" })).toBeVisible();
  await expect(taking.locator("[data-warning]")).toHaveCount(2);
  const week = page.locator('section[aria-labelledby="the-week"]');
  const weekBox = (await week.boundingBox())!;
  expect((await taking.boundingBox())!.y).toBeLessThan(weekBox.y);
  const rest = page.locator('[data-notices="rest"]');
  await expect(rest.locator("[data-warning]")).toHaveCount(1);
  expect((await rest.boundingBox())!.y).toBeGreaterThanOrEqual(
    weekBox.y + weekBox.height,
  );
  const panel = page.locator("[data-warnings]");
  // Highest level first, a notice each: a plain title that says the level in
  // words (Met Éireann's "Status Red - " said once, not twice), its validity
  // in Irish time, and what it does to the stars. Its kind and Met Éireann's
  // words fold under the chevron.
  await expect(panel.locator("[data-warning]")).toHaveCount(3);
  const items = panel.locator("[data-warning]");
  const headlines = panel.locator("[data-warning-headline]");
  await expect(items.nth(0)).toHaveAttribute("data-warning", "red");
  await expect(headlines.nth(0)).toHaveText(
    "Red marine violent storm warning from Valentia to Loop Head",
  );
  await expect(items.nth(1)).toHaveAttribute("data-warning", "orange");
  await expect(headlines.nth(1)).toHaveText("Orange wind warning for Kerry");
  await expect(items.nth(1)).toContainText(/Mon 14 Sept?, 13:00 to 16:00/);
  await expect(items.nth(2)).toHaveAttribute("data-warning", "yellow");
  await expect(headlines.nth(2)).toHaveText(
    "Yellow small craft warning for all coasts of Ireland",
  );
  await expect(items.nth(1).locator("time").first()).toHaveAttribute(
    "datetime",
    tomorrow(12),
  );
  // What a warning does to the stars, on the warning itself. One that does
  // nothing to them is its name and its dates.
  await expect(items.nth(0)).toContainText("no stars at these times");
  await expect(items.nth(1)).toContainText("no stars at these times");
  await expect(items.nth(2)).not.toContainText(/now|does not change/);
  await expect(items.nth(2)).not.toContainText("no stars");
  // No capital chip, no coloured bar down the side.
  for (const list of await panel.all())
    await expect(list).not.toContainText(/ORANGE|YELLOW|RED\b/);
  // The kind and the description, every word kept, folded underneath.
  const words = items.nth(1).getByText("• Large coastal waves");
  await expect(words).toBeHidden();
  const details = items.nth(1).getByRole("button", { name: "Details" });
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(items.nth(1).getByText(/^Wind warning: /)).toBeVisible();
  await expect(words).toBeVisible();
  // The credit goes with the words: under the chevron, and nowhere else.
  await expect(
    page.getByText(/CC BY 4\.0/).filter({ visible: true }),
  ).toHaveCount(1);
  await expect(
    items.nth(1).getByRole("link", { name: "met.ie", exact: true }),
  ).toHaveAttribute("href", "https://www.met.ie/warnings");
  await shot(page, "spot-page-warnings");

  await openDay(page, tomorrow(12));
  // Orange: the mark where the stars were, for each hour it covers.
  for (const hour of [12, 13, 14]) {
    const cell = row(page, tomorrow(hour)).locator("[data-hour-warning]");
    await expect(cell).toHaveAttribute("data-hour-warning", "orange");
    await expect(cell).not.toHaveAttribute("data-stars");
    await expect(cell.locator('[data-notice-mark="orange"]')).toBeVisible();
    await expect(cell).toContainText("Orange warning");
    await expect(cell.getByRole("img", { name: /of 5 stars/ })).toHaveCount(0);
  }
  // Yellow: the stars stay, with its mark beside them.
  for (const hour of [8, 9, 10]) {
    const cell = row(page, tomorrow(hour)).locator("[data-hour-warning]");
    await expect(cell).toHaveAttribute("data-hour-warning", "yellow");
    await expect(cell).toHaveAttribute("data-stars", /\d/);
    await expect(cell.locator('[data-notice-mark="yellow"]')).toBeVisible();
  }
  // Before and after, the hours are as they were.
  for (const hour of [11, 15])
    await expect(
      row(page, tomorrow(hour)).locator("[data-hour-warning]"),
    ).toHaveCount(0);

  // The mark names the warning.
  const orangeCell = row(page, tomorrow(13)).locator(
    "[data-hour-warning] button",
  );
  await orangeCell.scrollIntoViewIfNeeded();
  await orangeCell.hover();
  const tip = page
    .getByRole("tooltip")
    .filter({ hasText: "Orange wind warning" });
  // The warning alone: nothing of the stars.
  await expect(tip).toHaveCount(1);
  await expect(tip).not.toContainText(/star/);
  await shot(page, "spot-page-orange-hour");
  await page.keyboard.press("Escape");

  // Red, the day after: the same.
  await openDay(page, at(27 + 11));
  await expect(
    row(page, at(27 + 11)).locator(
      '[data-hour-warning="red"] [data-notice-mark="red"]',
    ),
  ).toBeAttached();
  await row(page, at(27 + 11)).scrollIntoViewIfNeeded();
  await shot(page, "spot-page-red-hours");
});

/** Four yellow warnings, as Brandon had on 26 Oct 2026 (#219). */
const FOUR = [
  warning({
    capId: "test.coasts",
    type: "small-craft",
    level: "yellow",
    headline: "Small Craft warning for all coasts of Ireland",
    onset: at(-2),
    expiry: tomorrow(18),
    regions: ["EI816", "EI817", "EI818"],
  }),
  warning({
    capId: "test.wind",
    level: "yellow",
    headline: "Status Yellow - Wind warning for Kerry, Clare, Galway",
    onset: tomorrow(10),
    expiry: tomorrow(16),
    regions: ["EI11"],
  }),
  warning({
    capId: "test.west",
    type: "small-craft",
    level: "yellow",
    headline:
      "Small Craft warning from Mizen Head to Slyne Head to Bloody Foreland",
    onset: tomorrow(22),
    expiry: at(27 + 31),
    regions: ["EI817"],
  }),
  warning({
    capId: "test.rain",
    type: "Rain",
    level: "yellow",
    headline: "Status Yellow - Rain warning for Cork, Kerry",
    onset: at(27 + 34),
    expiry: at(27 + 46),
    regions: ["EI11"],
  }),
];

for (const { width, height } of [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
])
  test(`four warnings leave the forecast where it was, at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await withWarnings(page, { ...fresh(), warnings: FOUR });
    await page.goto("/spot/brandon");
    await expect(heading(page)).toBeVisible({ timeout: 30000 });

    const panel = page.locator("[data-warnings]");
    const items = panel.locator("[data-warning]");
    await expect(items).toHaveCount(4);
    // Each says its own content once: no level twice, and Met Éireann's
    // words folded until asked for.
    for (const name of [
      "Yellow wind warning for Kerry, Clare, Galway",
      "Yellow rain warning for Cork, Kerry",
    ])
      await expect(
        panel.locator("[data-warning-headline]").filter({ hasText: name }),
      ).toHaveText(name);
    await expect(panel).not.toContainText("Status Yellow");
    await expect(panel).not.toContainText("does not change the stars");
    // None takes the stars, so two show and the other two fold behind
    // "more".
    const more = page.locator("[data-notices-more]");
    await expect(items.filter({ visible: true })).toHaveCount(2);
    await expect(more).toHaveText("Show 2 more");
    await expect(more).toHaveAttribute("aria-expanded", "false");
    // They sit under the wind and the waves and their key, before
    // what a rider can add: the forecast is what the page opens on. Their edges line up.
    const group = page.locator("[data-notices]");
    const week = page.locator('section[aria-labelledby="the-week"]');
    const weekBox = (await week.boundingBox())!;
    const groupBox = (await group.boundingBox())!;
    expect(groupBox.y).toBeGreaterThanOrEqual(weekBox.y + weekBox.height);
    const foot = page.locator("[data-foot]");
    const footBox = (await foot.boundingBox())!;
    expect(groupBox.y + groupBox.height).toBeLessThanOrEqual(footBox.y);
    expect(footBox.x).toBeCloseTo(groupBox.x, 0);
    expect(footBox.width).toBeCloseTo(groupBox.width, 0);
    // Scrolled to, the two and the way to the rest fit the width, whole.
    await group.scrollIntoViewIfNeeded();
    for (const item of [
      ...(await items.filter({ visible: true }).all()),
      more,
    ]) {
      const box = (await item.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const days = page.locator("[data-day-card]").first();
    await page.evaluate(() => window.scrollTo(0, 0));
    const withFour = (await days.boundingBox())!.y;
    // Pressed, all four, each with its details under the chevron.
    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(items.filter({ visible: true })).toHaveCount(4);
    for (const details of await items
      .getByRole("button", { name: "Details" })
      .all())
      await expect(details).toBeVisible();
    await shot(page, `spot-page-four-warnings-open-${width}`);
    await more.click();
    await expect(items.filter({ visible: true })).toHaveCount(2);

    const without = async () => {
      await page.unroute("**/marine/warnings.json");
      await withWarnings(page, { ...fresh(), warnings: [] });
      await page.reload();
      await expect(heading(page)).toBeVisible({ timeout: 30000 });
      await expect(panel).toHaveCount(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      return (await days.boundingBox())!.y;
    };
    // Under the forecast, four warnings leave the days where they were.
    await shot(page, `spot-page-four-warnings-${width}`);
    expect(Math.abs(withFour - (await without()))).toBeLessThan(1);
  });

test("a warnings file too old to trust shows nothing", async ({ page }) => {
  await withWarnings(page, file(new Date(clock - 4 * HOUR).toISOString()));
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  await expect(page.locator("[data-day-card]").nth(1)).toBeVisible();
  await expect(page.locator("[data-warnings]")).toHaveCount(0);
  await expect(page.locator("[data-hour-warning]")).toHaveCount(0);
});

test("a day's card has room for its warning's mark", async ({ page }) => {
  await withWarnings(page, fresh());
  await page.goto("/spot/brandon");
  await expect(heading(page)).toBeVisible({ timeout: 30000 });
  const cards = page.locator("[data-day-card]");
  await expect(cards.locator("[data-notice-mark]").first()).toBeAttached();
  for (const width of [390, 820, 1120, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const spilt = await cards.evaluateAll((all) =>
      all
        .filter((card) => card.scrollWidth > card.clientWidth)
        .map((card) => card.textContent),
    );
    expect(spilt, `at ${width}px`).toEqual([]);
  }
});
