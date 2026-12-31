import { expect, test } from "./fixtures";

/**
 * A rider's own stars, as the stars' page says them. They are made and
 * changed in Settings, from the site menu (e2e/customise-tour.spec.ts);
 * here they are stored as Settings stores them, and read back.
 *
 * Since 25 October 2026 there is one rating, ours, unless the rider has
 * their own (version 3). A rating stored before then belonged to a level
 * (Learning, Riding, Advanced) and is not read: the rider is rated on ours,
 * and nothing breaks.
 */

/** Stars a rider made their own in Settings: four numbers and the shore. */
const OWN = {
  version: 3,
  wind: { min: 13, sweetLow: 16, sweetHigh: 20, max: 28 },
  direction: { onshore: 1, crossOn: 0, cross: 0, crossOff: 2, offshore: 5 },
};

test("How the stars work is drawn on the rider's own stars", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    (own) =>
      localStorage.setItem(
        "force5.prefs.v1",
        JSON.stringify({
          version: 3,
          rider: { weightKg: 75, wings: [], custom: own },
        }),
      ),
    OWN,
  );
  await page.goto("/stars?spot=brandon");
  await expect(
    page.getByRole("heading", { name: "These are your own stars" }),
  ).toBeVisible({ timeout: 30000 });
  // Their own numbers along the slider: too light under 13, five stars from
  // 16 to 20, and nothing over a gust of 28.
  for (const run of ["0:0", "13:1", "16:5", "21:4"])
    await expect(
      page.locator(`[data-star-scale="wind"] [data-run="${run}"]`),
    ).toBeAttached();
  // Their own shore: two stars off cross-offshore, onshore one; offshore
  // never, for everyone.
  const dial = page.locator("[data-beach-dial]");
  for (const [angle, says] of [
    [130, "It loses 2 stars."],
    [0, "It loses 1 star."],
    [180, "It never gets stars."],
  ] as const) {
    await page
      .getByRole("slider", { name: "Wind direction", exact: true })
      .fill(String(angle));
    await expect(dial).toContainText(says);
  }
  // 25 gusting 30 is four of ours, and none of theirs.
  await page.getByRole("slider", { name: "Wind", exact: true }).fill("25");
  await page.getByRole("slider", { name: "Gusts", exact: true }).fill("30");
  await expect(
    page.locator("[data-try-wind] [aria-live] svg[role=img]"),
  ).toHaveAttribute("aria-label", "0 of 5 stars");
  expect(errors).toEqual([]);
});

test("a rating stored for a level, before there was one rating, is ours", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({
        version: 2,
        rider: {
          weightKg: 90,
          skill: "beginner",
          gusty: "lots",
          wings: [],
          // Saved by the levels' rating: version 1, started from Learning.
          custom: {
            version: 1,
            base: "beginner",
            wind: { min: 15, sweetLow: 18, sweetHigh: 23, max: 27 },
            gust: { fine: 24, worst: 30, most: 3 },
            direction: {
              onshore: 0.5,
              crossOn: 0,
              cross: 0,
              crossOff: 2.5,
              offshore: 0,
            },
          },
          keptCustom: {
            version: 2,
            base: "advanced",
            wind: { min: 10, sweetLow: 14, sweetHigh: 26, max: 34 },
            direction: {
              onshore: 0,
              crossOn: 0,
              cross: 0,
              crossOff: 1,
              offshore: 3,
            },
          },
        },
      }),
    ),
  );
  await page.goto("/stars?spot=brandon");
  await expect(
    page.getByRole("heading", { name: "Make the stars yours" }),
  ).toBeVisible({ timeout: 30000 });
  for (const run of ["11:1", "15:5", "23:4"])
    await expect(
      page.locator(`[data-star-scale="wind"] [data-run="${run}"]`),
    ).toBeAttached();
  await expect(page.locator("main")).not.toContainText(
    /Learning|Advanced|Riding level/,
  );
  expect(errors).toEqual([]);
});
