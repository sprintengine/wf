import { expect, openChips, test, type Page } from "./fixtures";
import { SAMPLE_CLOCK } from "./columns";

/**
 * The finder under the width for the list beside the map (src/App.tsx
 * `narrow`): Map | List, the map first, with no top bar over it: the
 * wordmark, the search, List and the site menu float over its top
 * (src/App.tsx `mapTools`). On the map the best five spots in
 * view are pills and the rest beads; a pill tapped turns light and opens its
 * peek beside it, a second tap opens the spot; a tap among close spots
 * peeks the nearest, with no list to choose from; a spot found by the search
 * is flown to and peeked.
 */
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7.5 * 3600000);

const foot = (page: Page) => page.locator("[data-narrow-foot]");
/** The button to the finder's other view: List over the map, Map in the list's top bar. */
const switchTo = (page: Page, name: "Map" | "List") =>
  page.locator("[data-view-switch]:visible").filter({ hasText: name });
/** The buttons floating over the top of a whole-screen map. */
const tools = (page: Page) => page.locator("[data-chart-tools]");
const pills = (page: Page) => page.locator(".spot-marker.lt-pilled");
const peek = (page: Page) => page.locator("[data-spot-peek]");

/** The ids of the spots with a pill, in no order. */
const pilled = (page: Page) =>
  pills(page).evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-spot-id")!).sort(),
  );

async function openMap(page: Page) {
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(page.locator(".map-lights.is-moving")).toHaveCount(0);
  await expect
    .poll(() => pills(page).count(), { timeout: 30000 })
    .toBeGreaterThan(0);
}

test("on the narrowest phone the four chips, opened, stand one above the other over the dock, each its glyph and its word", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openMap(page);
  await openChips(page);
  const chips = foot(page).locator("[data-map-field]");
  await expect(chips).toHaveCount(4, { timeout: 20000 });
  const dockBox = (await foot(page).locator(".map-dock").boundingBox())!;
  let above = 0;
  for (const chip of await chips.all()) {
    const box = (await chip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(dockBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(dockBox.x + dockBox.width);
    // Each under the one before it, and all of them over the row of hours.
    expect(box.y).toBeGreaterThanOrEqual(above);
    expect(box.y + box.height).toBeLessThanOrEqual(dockBox.y);
    above = box.y + box.height;
    await expect(chip.locator("svg").first()).toBeVisible();
    await expect(chip.locator(".md-word")).toBeVisible();
    expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
});

test("the map opens first, then the list, which has no dock", async ({
  page,
}) => {
  await openMap(page);
  await expect(foot(page)).toHaveAttribute("data-narrow-foot", "map");
  await expect(switchTo(page, "List")).toBeVisible();
  await expect(switchTo(page, "Map")).toHaveCount(0);
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  // The dock is one row a control's height, the strip of hours with the
  // hour in words on its playhead. Over its right end stand the map's own
  // locate button and, under it, the field that is on as one round button,
  // Wind's at first. No play, no day arrows (the list's head steps the
  // days), and no zoom buttons. The legend stands over the row for a moment
  // as the map opens, and goes.
  const hours = foot(page).locator("[data-time-strip]");
  await expect(hours).toBeVisible();
  await expect(hours.getByRole("button")).toHaveCount(0);
  await expect(foot(page).getByRole("button", { name: /^Play/ })).toHaveCount(
    0,
  );
  const fold = foot(page).locator("[data-map-fold]");
  await expect(fold).toHaveAttribute("data-map-fold", "wind", {
    timeout: 20000,
  });
  await expect(foot(page).locator("[data-map-field]")).toHaveCount(0);
  const dockBox = (await foot(page).locator(".map-dock").boundingBox())!;
  expect(dockBox.height).toBeLessThanOrEqual(48);
  const foldBox = (await fold.boundingBox())!;
  const trackBox = (await foot(page)
    .locator("[data-hour-track]")
    .boundingBox())!;
  // The round button is over the row's right end, and the hours have the
  // whole row.
  expect(foldBox.y + foldBox.height).toBeLessThanOrEqual(dockBox.y);
  expect(
    Math.abs(foldBox.x + foldBox.width - (dockBox.x + dockBox.width)),
  ).toBeLessThanOrEqual(2);
  const locateBox = (await foot(page)
    .getByRole("button", { name: "Use my location" })
    .boundingBox())!;
  expect(locateBox.y + locateBox.height).toBeLessThanOrEqual(foldBox.y);
  expect(trackBox.width).toBeGreaterThanOrEqual(dockBox.width - 24);
  expect(trackBox.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator(".map-legend")).toHaveCount(0, { timeout: 8000 });
  // Pressed, the button opens the four chips in its place, one above the
  // other: Wind, Waves (once the page is idle), Weather and Tide, every one
  // inside the dock's width and none cut short. The hours stay under them.
  await openChips(page);
  const chips = foot(page).locator("[data-map-field]");
  await expect(chips).toHaveCount(4, { timeout: 20000 });
  await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
  await expect(hours).toBeVisible();
  await expect(fold).toHaveCount(0);
  for (const chip of await chips.all()) {
    const box = (await chip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(dockBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(dockBox.x + dockBox.width);
    expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await expect(page.locator(".map-legend")).toHaveCount(0);
  // Choosing one closes them: the button is back and is the field chosen,
  // and its legend stands over the row for a moment and goes.
  await chips.nth(1).tap();
  await expect(fold).toHaveAttribute("data-map-fold", "waves");
  await expect(foot(page).locator("[data-map-field]")).toHaveCount(0);
  await expect(page.locator('[data-map-key="over"] .map-legend')).toBeVisible();
  await expect(page.locator(".map-legend")).toHaveCount(0, { timeout: 8000 });
  // And Escape closes them with nothing chosen.
  await openChips(page);
  await page.keyboard.press("Escape");
  await expect(foot(page).locator("[data-map-field]")).toHaveCount(0);
  await expect(fold).toHaveAttribute("data-map-fold", "waves");
  await expect(page.getByRole("button", { name: "Zoom in" })).toHaveCount(0);
  await expect(
    foot(page).getByRole("button", { name: "Use my location" }),
  ).toBeVisible();
  await expect(page.locator("[data-spot-finder]")).toBeHidden();

  // The best five in view at most; the rest beads.
  const n = await pills(page).count();
  expect(n).toBeLessThanOrEqual(5);
  expect(await page.locator(".spot-marker.lt-bead").count()).toBeGreaterThan(
    100,
  );
  // Held through a scrub of the hours.
  const before = await pilled(page);
  await foot(page).locator("[data-hour-track]").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(600);
  expect(await pilled(page)).toEqual(before);

  // The list: the head and the cards, under the top bar, with Map in the
  // bar where List stood over the map. The dock goes with its hours and its
  // fields, the cards having them.
  const switchBox = (await switchTo(page, "List").boundingBox())!;
  await switchTo(page, "List").tap();
  await expect(foot(page)).toHaveAttribute("data-narrow-foot", "list");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator("[data-finder-heart]")).toBeVisible();
  await expect(foot(page).locator("[data-time-strip]")).toHaveCount(0);
  await expect(foot(page).locator("[data-map-field]")).toHaveCount(0);
  // The day by its name alone, whole.
  await page.getByRole("button", { name: "Next day" }).tap();
  const day = page.locator("[data-finder-day]");
  await expect
    .poll(() => day.evaluate((el: HTMLElement) => el.innerText.trim()))
    .toBe("Tomorrow");
  expect(await day.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  const switchAfter = (await switchTo(page, "Map").boundingBox())!;
  const bar = (await page.locator("[data-top-bar]").boundingBox())!;
  expect(switchAfter.y + switchAfter.height).toBeLessThanOrEqual(
    bar.y + bar.height,
  );
  // Map stands in the bar about where List stood over the map.
  expect(Math.abs(switchAfter.x - switchBox.x)).toBeLessThan(12);
  // The heart off, the list is the spots the map showed.
  expect(await page.locator("[data-spot-card]").count()).toBeLessThanOrEqual(
    30,
  );
  await switchTo(page, "Map").tap();
  await expect(foot(page)).toHaveAttribute("data-narrow-foot", "map");
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
});

test("a phone's full chart is the menu's alone, and the menu leads back to the finder", async ({
  page,
}) => {
  await page.goto("/");
  await expect(switchTo(page, "List")).toBeVisible();
  const bar = page.locator("[data-top-bar]");
  // The map has the screen, with no top bar: the wordmark, the search, List
  // and the site menu float over it, and there is no Chart button among them.
  await expect(bar).toBeHidden();
  await expect(
    tools(page).getByRole("link", { name: "wingfoil.ie, the Spot finder" }),
  ).toBeVisible();
  for (const name of ["Search spots", "List", "Site menu"])
    await expect(tools(page).getByRole("button", { name })).toBeVisible();
  await expect(tools(page).getByRole("button", { name: "Layers" })).toHaveCount(
    0,
  );
  await expect(tools(page).getByText("Chart", { exact: true })).toHaveCount(0);
  await tools(page).getByRole("button", { name: "Site menu" }).tap();
  await expect(
    page.getByRole("link", { name: "Take the tour", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Chart", exact: true }).tap();
  await expect(page).toHaveURL(/\/\?map$/);
  await expect(page.locator('.workspace[data-chart="full"]')).toBeVisible({
    timeout: 30000,
  });
  // The chart alone: no top bar, no Map | List, no zoom; the wordmark, the
  // search, Layers and the menu float over it.
  await expect(bar).toBeHidden();
  await expect(page.locator("[data-view-switch]:visible")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Zoom in" })).toHaveCount(0);
  for (const name of ["Search spots", "Layers", "Site menu"])
    await expect(tools(page).getByRole("button", { name })).toBeVisible();
  // The chart's spots are rings, not the map's pills and beads (2026-11-14).
  await expect(page.locator(".spot-marker")).toHaveCount(149);
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(
    page.locator(".spot-marker .lt-ring:visible").first(),
  ).toBeVisible();
  await expect(page.locator(".spot-marker.lt-pilled")).toHaveCount(0);
  await expect(page.locator(".spot-marker.lt-bead")).toHaveCount(0);
  // The menu's Spot finder takes the rider back to the finder.
  await tools(page).getByRole("button", { name: "Site menu" }).tap();
  await page.getByRole("link", { name: "Spot finder", exact: true }).tap();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.workspace[data-chart="full"]')).toHaveCount(0);
  await expect(switchTo(page, "List")).toBeVisible();
  await expect(tools(page).getByRole("button", { name: "Layers" })).toHaveCount(
    0,
  );
  // A link to a spot on the chart, from elsewhere, opens the spot's own page.
  await page.goto("/?spot=keel");
  await expect(page).toHaveURL(/\/spot\/keel/);
  await expect(
    page.locator("[data-top-bar]").getByRole("link", { name: "Chart" }),
  ).toHaveCount(0);
});

test("after dark the map opens on the hour now, not on tomorrow", async ({
  page,
}) => {
  // The suite's own clock: 22:00 Irish summer time, after last light.
  await page.goto("/");
  await expect(page.locator("[data-hour-when]")).toHaveText(/^Today \d\d:00$/, {
    timeout: 30000,
  });
});

test("a spot opened from the map's peek has no pills of the map over it", async ({
  page,
}) => {
  await openMap(page);
  const id = await pills(page).evaluateAll(
    (els) =>
      els
        .map((el) => ({
          id: el.getAttribute("data-spot-id")!,
          top: el.getBoundingClientRect().top,
        }))
        .sort((a, b) => a.top - b.top)[0].id,
  );
  await page.locator(`.spot-marker[data-spot-id="${id}"] .lt-pill`).tap();
  await peek(page).locator("a").first().tap();
  await expect(page).toHaveURL(new RegExp(`/spot/${id}`), { timeout: 30000 });
  await expect(page.locator(".map-under-page")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".lt-pill:visible")).toHaveCount(0);
  // And they are back with the map.
  await page.goBack();
  await expect
    .poll(() => page.locator(".lt-pill:visible").count())
    .toBeGreaterThan(0);
});

test("a pill on the map says its figure, listed or not", async ({ page }) => {
  await openMap(page);
  await openChips(page);
  await foot(page).getByRole("button", { name: "Weather" }).tap();
  await expect
    .poll(
      () =>
        pills(page)
          .locator(".lt-pill")
          .evaluateAll((els) => els.map((el) => el.textContent!.trim())),
      { timeout: 30000 },
    )
    .not.toContain("–");
});

test("a pill tapped turns light and peeks; tapped again it opens its spot", async ({
  page,
}) => {
  await openMap(page);
  const id = (await pills(page).first().getAttribute("data-spot-id"))!;
  const pill = page.locator(`.spot-marker[data-spot-id="${id}"] .lt-pill`);
  await pill.tap();
  await expect(peek(page)).toHaveAttribute("data-spot-peek", id);
  await expect(
    page.locator(`.spot-marker.sel[data-spot-id="${id}"]`),
  ).toHaveCount(1);
  // The wind and the weather, with no names: each says what it is by its
  // glyph or unit. The sample has no sea or tide, so those lines are left
  // out, and the peek says nothing in their place.
  for (const line of ["wind", "weather"])
    await expect(
      peek(page).locator(`[data-peek-line="${line}"]`),
    ).toBeVisible();
  await expect(peek(page).locator("[data-peek-line]")).toHaveCount(2);
  // A small card, its name the link and no other button, and no words about
  // tapping or about stars it does not have.
  await expect(peek(page).locator("a, button")).toHaveCount(1);
  await expect(peek(page).locator("[data-peek-open]")).toHaveAttribute(
    "href",
    new RegExp(`/spot/${id}`),
  );
  await expect(peek(page)).not.toContainText(/Tap again|No stars|Dark|Co\./);
  expect((await peek(page).boundingBox())!.width).toBeLessThanOrEqual(220);
  // Beside its pill, clear of it, under the controls at the top, above the
  // dock, and on the screen.
  const box = (await peek(page).boundingBox())!;
  const lit = (await pill.boundingBox())!;
  expect(
    box.x >= lit.x + lit.width ||
      box.x + box.width <= lit.x ||
      box.y >= lit.y + lit.height ||
      box.y + box.height <= lit.y,
  ).toBe(true);
  const toolsBox = (await tools(page).boundingBox())!;
  const dockBox = (await foot(page).locator(".map-dock").boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(toolsBox.y + toolsBox.height);
  expect(box.y + box.height).toBeLessThanOrEqual(dockBox.y);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  // Tapped again, a moment on, its spot.
  await page.waitForTimeout(500);
  await page.locator(`.spot-marker[data-spot-id="${id}"] .lt-pill`).tap();
  await expect(page).toHaveURL(new RegExp(`/spot/${id}`), { timeout: 30000 });
});

test("a tap among close spots peeks the nearest, with no list", async ({
  page,
}) => {
  await openMap(page);
  // Two beads within a bead's reach of each other, neither under a pill.
  const at = await page.evaluate(() => {
    const reach = [
      ...document.querySelectorAll<HTMLElement>(".spot-marker.lt-bead"),
    ]
      .filter((el) => !el.classList.contains("lt-under"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.dataset.spotId!,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        };
      });
    const beads = reach.filter(
      (b) => b.y > 80 && b.y < 560 && b.x > 20 && b.x < 370,
    );
    for (const a of beads)
      for (const b of beads) {
        if (a === b || Math.hypot(a.x - b.x, a.y - b.y) >= 14) continue;
        // A quarter of the way from one to the other, where no third bead
        // stands nearer: the first is nearest.
        const x = a.x + (b.x - a.x) / 4;
        const y = a.y + (b.y - a.y) / 4;
        const d = Math.hypot(a.x - x, a.y - y);
        if (reach.every((c) => c === a || Math.hypot(c.x - x, c.y - y) > d))
          return { id: a.id, x, y };
      }
    return null;
  });
  expect(at).not.toBeNull();
  await page.touchscreen.tap(at!.x, at!.y);
  await expect(peek(page)).toHaveAttribute("data-spot-peek", at!.id);
  await expect(page.locator("[data-spots-here]")).toHaveCount(0);
  // Escape closes it, as a tap away from the spots does.
  await page.keyboard.press("Escape");
  await expect(peek(page)).toHaveCount(0);
});

test("a spot found by the search is flown to, its pill light, its peek open", async ({
  page,
}) => {
  await openMap(page);
  await tools(page).getByRole("button", { name: "Search spots" }).tap();
  await page.getByRole("combobox", { name: "Search spots" }).fill("keel");
  await page
    .getByRole("listbox", { name: "Spots" })
    .getByRole("option")
    .first()
    .tap();
  await expect(peek(page)).toHaveAttribute("data-spot-peek", "keel");
  await expect(
    page.locator('.spot-marker.sel.lt-pilled[data-spot-id="keel"]'),
  ).toHaveCount(1, { timeout: 30000 });
  await expect(
    page.locator('.spot-marker[data-spot-id="keel"]'),
  ).toBeInViewport();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("use my location names the nearest spot over the map, until it is closed", async ({
  page,
}) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 53.35, longitude: -6.26 });
  await openMap(page);
  const near = page.locator("[data-near-you]");
  await expect(near).toHaveCount(0);
  await page.locator("[data-locate]:visible").tap();
  await expect(near).toContainText(/\d+ km from you/);
  await expect(near.getByRole("link")).toHaveAttribute("href", /\/spot\//);
  // Its whole name is read, not the start of it.
  expect(
    await near
      .getByRole("link")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  await near.getByRole("button", { name: "Close" }).tap();
  await expect(near).toHaveCount(0);
});
