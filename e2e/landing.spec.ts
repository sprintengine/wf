import { expect, test } from "./fixtures";

/**
 * The landing page (landing/web/LandingApp.tsx): what a first-time visitor
 * is shown at the root. This build keeps the bare root for the Spot finder
 * (`VITE_LANDING_FIRST_VISIT=0`, see `preview:e2e`), because every test
 * starts as a first-time visitor, so the page is opened here at `/?welcome`,
 * which shows it to anybody. Who is shown it at the bare root is tested in
 * landing/web/visitor.test.ts.
 */

const VISITED = "wingfoil.visited.v1";
const visited = (page: import("@playwright/test").Page) =>
  page.evaluate((key) => localStorage.getItem(key), VISITED);

test("the bare root is still the Spot finder in this build", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".ld")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next day" })).toBeVisible();
  // Any page but the landing page marks the device as one that has visited.
  expect(await visited(page)).toBe("1");
});

test.describe("the landing page", () => {
  test.use({ reducedMotion: "reduce" });

  test("says what the site is, and shows it in sections", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/?welcome");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The wing foil forecast for Ireland. Free, by riders, for riders.",
    );
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Find the best spots nearest to you.",
      "Choose the wind you like.",
      "See how deep the water is, at every hour of the tide.",
      "See the water before you go.",
      "By the community, for the community.",
      "All of it is free.",
    ]);
    // The map is not under it: the page is a bundle of its own.
    await expect(page.locator(".maplibregl-canvas")).toHaveCount(0);
    // It leaves no mark, so a first-time visitor who reloads sees it again.
    expect(await visited(page)).toBeNull();
    expect(errors).toEqual([]);
  });

  test("Force 5 links to what it is, on the stars page", async ({ page }) => {
    await page.goto("/?welcome");
    await page.getByRole("link", { name: "Force 5", exact: true }).click();
    await expect(page).toHaveURL(/\/stars#force-5$/);
    await expect(
      page.getByRole("heading", { name: "Force 5, our wind and wave model" }),
    ).toBeInViewport();
  });

  test("its pictures of the site are all there", async ({ page }) => {
    await page.goto("/?welcome");
    // Scrolled to its foot, so the pictures further down are asked for.
    await page.locator(".ld-foot").scrollIntoViewIfNeeded();
    const pictures = page.locator('.ld img[src^="/landing/"]');
    await expect(pictures).toHaveCount(11);
    await expect
      .poll(() =>
        pictures.evaluateAll((imgs) =>
          (imgs as HTMLImageElement[]).every(
            (img) => img.complete && img.naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);
  });

  test("the stars follow the lightest wind that the rider likes", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    const lit = (row: number) =>
      page.locator(".ld-spot").nth(row).locator("svg.is-lit");
    // Ours: 11 knots is one star, 15 knots is five.
    await expect(page.locator('[data-scene="rate-from"]')).toHaveText("11");
    await expect(lit(2)).toHaveCount(5);
    await expect(lit(4)).toHaveCount(1);
    // Dragged to 17 knots, 15 knots is too light and has none.
    const track = page.locator('[data-scene="rate-track"]');
    await track.scrollIntoViewIfNeeded();
    const box = (await track.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.22, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.34, box.y + 30, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('[data-scene="rate-from"]')).toHaveText("17");
    await expect(lit(2)).toHaveCount(0);
    await expect(lit(4)).toHaveCount(0);
  });

  test("the community's features are shown, each in a picture", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    await page.getByRole("link", { name: "Community", exact: true }).click();
    // The phone opens on the map with events on it.
    await expect(page.locator(".ld-shots img").first()).toHaveAttribute(
      "src",
      "/landing/phone-events.webp",
    );
    const community = page.locator("#community");
    await expect(community.getByRole("heading", { level: 3 })).toHaveText([
      "Schedule events",
      "Track your activities",
      "Climb the global leaderboards",
    ]);
    await expect(community.getByRole("img")).toHaveCount(3);
    // With less motion asked for, the events are out of their spot already.
    await expect(community.locator('[data-scene="events"]')).toHaveAttribute(
      "src",
      "/landing/community-events.webp",
    );
    for (const picture of await community.getByRole("img").all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toHaveJSProperty("complete", true);
      await expect(picture).not.toHaveJSProperty("naturalWidth", 0);
    }
  });

  test("the AI page's stage is its last section, under a heading of its own", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    await page.locator("#ai").scrollIntoViewIfNeeded();
    await expect(page.locator("#ai [data-app]")).toHaveText([
      "Add to ChatGPT",
      "Add to Grok",
      "Add to Perplexity",
      "Add to Mistral Vibe",
      "Another app",
    ]);
    // One h1 on the page: the stage's line is an h2 here.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("#ai h2")).toHaveText(
      "wingfoil.ie is fully compatible with your bots.",
    );
  });

  test("Open the forecast goes to the Spot finder, for good", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    await page.getByRole("link", { name: "Open the forecast" }).first().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Next day" })).toBeVisible();
    expect(await visited(page)).toBe("1");
  });

  test("on a phone, nothing is wider than the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?welcome");
    await page.locator(".ld-foot").scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
});
