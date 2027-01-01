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
  await expect(
    page.getByRole("button", { name: "Next day" }).first(),
  ).toBeVisible();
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
      "The community-driven wing foiling platform. Now launching in Ireland.",
    );
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      // Its logo, which a screen reader is not told, and then the name.
      /The Force 5 physics engine$/,
      "Intertidal seabed, modelled on 10 years of data.",
      "Personalise your ideal conditions.",
      "By the community, for the community.",
      "Your number one spot for wing foiling in Ireland.",
    ]);
    // The map is not under it: the page is a bundle of its own.
    await expect(page.locator(".maplibregl-canvas")).toHaveCount(0);
    // It leaves no mark, so a first-time visitor who reloads sees it again.
    expect(await visited(page)).toBeNull();
    expect(errors).toEqual([]);
  });

  test("Force 5 links to what it is, on the stars page", async ({ page }) => {
    await page.goto("/?welcome");
    await page
      .locator("#force-5")
      .getByRole("link", { name: "How Force 5 works" })
      .click();
    await expect(page).toHaveURL(/\/stars#force-5$/);
    await expect(
      page.getByRole("heading", {
        name: "Force 5, our physics engine for wind and waves",
      }),
    ).toBeInViewport();
  });

  test("its pictures of the site are all there", async ({ page }) => {
    await page.goto("/?welcome");
    // Scrolled to its foot, so the pictures further down are asked for.
    await page.locator(".ld-foot").scrollIntoViewIfNeeded();
    const pictures = page.locator('.ld img[src^="/landing/"]');
    await expect(pictures).toHaveCount(14);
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
    // Ours: 11 knots is one star, 17 knots is five, less one for the wind
    // blowing cross-offshore.
    await expect(page.locator('[data-scene="rate-from"]')).toHaveText("11");
    await expect(lit(2)).toHaveCount(4);
    await expect(lit(4)).toHaveCount(1);
    // Dragged to 17 knots, 11 knots is too light and has none.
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

  test("the wind directions and the riding angle have a screen each", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    const card = page.locator('[data-scene="rate"]');
    await card.scrollIntoViewIfNeeded();
    // The onshore dot, dragged in to three stars off: Strandhill's five
    // stars at 20 knots are two.
    await card.getByRole("button", { name: "Direction" }).click();
    const lit = card.locator('[data-scene="rate-shores"] .ld-spot').nth(1);
    await expect(lit.locator("svg.is-lit")).toHaveCount(5);
    const drag = async (name: string, dot: number, up: number) => {
      const handle = card.locator(`[data-scene="rate-${name}"] .ld-dot`);
      await expect(handle.nth(dot)).toBeInViewport();
      // Still, once the card has slid.
      await handle.nth(dot).hover();
      const box = (await handle.nth(dot).boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const pic = (await card
        .locator(`[data-scene="rate-${name}"] svg`)
        .boundingBox())!;
      await page.mouse.down();
      await page.mouse.move(x, y - up * pic.width, { steps: 6 });
      await page.mouse.up();
    };
    await drag("web", 6, 60 / 380);
    await expect(lit.locator("svg.is-lit")).toHaveCount(2);
    // The upwind edge, dragged up from straight across the wind.
    await card.getByRole("button", { name: "Angle" }).click();
    await expect(card.locator('[data-scene="rate-up"]')).toHaveText("0°");
    await drag("angle", 0, 60 / 312);
    await expect(card.locator('[data-scene="rate-up"]')).toHaveText("25°");
    // And the map shows the angles that were set.
    await card.getByRole("button", { name: "On the map" }).click();
    await expect(card.locator(".ld-ride")).toHaveAttribute(
      "data-ride",
      "25 10",
    );
    await expect(card.locator(".ld-ride [data-loupe]")).toBeInViewport();
  });

  test("a press copies the prompt that connects the rider's bot", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/?welcome");
    const button = page.getByRole("button", {
      name: "Copy prompt for bots",
    });
    const words = button.getByText("Prompt for bots");
    await expect(words).toBeHidden();
    await button.hover();
    await expect(words).toBeVisible();
    await button.click();
    await expect(button).toHaveText("Prompt copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/MCP server at https?:\/\/\S+\/api\/mcp /);
  });

  test("the community's features are shown, each in a picture", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    await page.getByRole("link", { name: "Community", exact: true }).click();
    const community = page.locator("#community");
    await expect(community.getByRole("heading", { level: 3 })).toHaveText([
      "Schedule events",
      "Track your activities",
      "Climb the leaderboards",
      "Film your favourite spot",
      "Earn community points",
    ]);
    await expect(
      community.getByRole("list", { name: "The levels" }).locator("li"),
    ).toHaveCount(6);
    const pictures = community.locator("img");
    await expect(pictures).toHaveCount(5);
    await expect(
      community.getByRole("img", { name: /sports watch/ }),
    ).toBeVisible();
    // With less motion asked for, the events are out of their spot already.
    await expect(community.locator('[data-scene="events"]')).toHaveAttribute(
      "src",
      "/landing/community-events.webp",
    );
    for (const picture of await pictures.all()) {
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
      "Add to Claude",
      "Add to Grok",
      "Add to Perplexity",
      "Add to Mistral Vibe",
      "Add to Claude Code",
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
    await expect(
      page.getByRole("button", { name: "Next day" }).first(),
    ).toBeVisible();
    expect(await visited(page)).toBe("1");
  });

  test("filming a spot goes to the page that takes the video", async ({
    page,
  }) => {
    await page.goto("/?welcome");
    const film = page.locator(".is-film");
    await film.scrollIntoViewIfNeeded();
    await expect(film.locator(".ld-film img").first()).toBeVisible();
    await film.getByRole("link", { name: "Add a webcam" }).click();
    await expect(page).toHaveURL(/\/add-webcam$/);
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

test("the phone and the laptop run the site itself", async ({ page }) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 700,
    "a small screen has pictures of it",
  );
  await page.goto("/?welcome");
  const laptop = page.locator('[data-scene="mac"]');
  await laptop.scrollIntoViewIfNeeded();
  const spot = laptop.frameLocator('iframe[src="/spot/kilcrea?at=best"]');
  await expect(spot.getByRole("heading", { level: 1 })).toContainText(
    "Kilcrea",
    { timeout: 30000 },
  );
  // On its graph, for the finger to drag along.
  await expect(spot.locator("[data-graph-svg]").first()).toBeAttached();
  await page.locator('[data-scene="phone"]').scrollIntoViewIfNeeded();
  const finder = page
    .locator('[data-scene="phone"]')
    .frameLocator('iframe[src*="near="]');
  await expect(finder.locator(".maplibregl-canvas")).toBeAttached({
    timeout: 30000,
  });
  // They keep nothing: the reader is still a first-time visitor.
  expect(await visited(page)).toBeNull();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("wingfoil.finder.location.v1"),
    ),
  ).toBeNull();
});
