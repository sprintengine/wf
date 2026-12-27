import {
  openCounty,
  expect,
  chosenPlace,
  test,
  timeSlider,
  type Page,
} from "./fixtures";

/**
 * The page from the keys alone (#222). The first stop is a skip link, out of
 * sight until it has the focus, to what the page is for: the list, or on
 * the full chart its time, the scrub bar's slider. The chart's
 * lights are one stop (force5/src/lights.ts): Tab comes to one, the arrows
 * walk them, Enter opens one, and Escape leaves them for the chart. With a
 * stop a light, the forecast lay a hundred and fifty presses of Tab from the
 * top.
 */

/**
 * Every light made, and with `rated`, rated: over the whole of Ireland. On a
 * spot the chart is flown in to, the lights out of view wait for their
 * ratings until they come into it.
 */
async function lightsUp(page: Page, rated = true) {
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  if (rated)
    await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
      timeout: 30000,
    });
}

/** What has the focus: a light, the scrub bar, the skip link, or something else. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      light: el?.classList.contains("spot-marker")
        ? (el.dataset.spotId ?? null)
        : null,
      bar: !!el?.closest(".scrub"),
      skip: el?.hasAttribute("data-skip-link") ?? false,
      name: el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "",
    };
  });

/** Presses Tab from the top of the page until `done`, and counts them. */
async function tabsUntil(
  page: Page,
  done: (at: Awaited<ReturnType<typeof focused>>) => boolean,
  most = 60,
) {
  const lights = new Set<string>();
  for (let n = 1; n <= most; n++) {
    await page.keyboard.press("Tab");
    const at = await focused(page);
    if (at.light) lights.add(at.light);
    if (done(at)) return { presses: n, lights: lights.size };
  }
  throw new Error(`not reached in ${most} presses of Tab`);
}

test("the first stop skips to the chart's time, and the lights are one stop on the way", async ({
  page,
}) => {
  await page.goto("/?spot=brandon");
  await lightsUp(page, false);
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });

  // Out of sight until the keys come to it, and then the first stop.
  const skip = page.locator("[data-skip-link]");
  await expect(skip).toHaveText("Skip to the time");
  expect((await skip.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
  await page.keyboard.press("Tab");
  expect((await focused(page)).skip).toBe(true);
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(timeSlider(page)).toBeFocused();
  expect((await focused(page)).bar).toBe(true);
  // And the arrows step it from there.
  const at = Number(await timeSlider(page).inputValue());
  await page.keyboard.press("ArrowRight");
  await expect(timeSlider(page)).toHaveValue(String(at + 1));

  // Without it, the time is a dozen presses from the top, past the chart's
  // buttons, one light and the small print.
  await page.reload();
  await lightsUp(page, false);
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  const way = await tabsUntil(page, (at) => at.bar);
  expect(way.lights).toBe(1);
  expect(way.presses).toBeLessThan(19);
  await expect(page.locator('.spot-marker[tabindex="0"]')).toHaveCount(1);
});

test("the arrows walk the lights, Enter opens one, and Escape leaves them", async ({
  page,
}) => {
  await page.goto("/?map");
  await lightsUp(page);
  await openCounty(page, "Kerry");
  const first = await tabsUntil(page, (at) => !!at.light);
  expect(first.lights).toBe(1);
  const from = (await focused(page)).light!;
  const box = await page
    .locator(`.spot-marker[data-spot-id="${from}"]`)
    .boundingBox();

  // An arrow goes to another light that way, and the chart does not pan.
  await page.keyboard.press("ArrowRight");
  const to = (await focused(page)).light;
  expect(to).not.toBeNull();
  expect(to).not.toBe(from);
  const there = await page
    .locator(`.spot-marker[data-spot-id="${to}"]`)
    .boundingBox();
  expect(there!.x).toBeGreaterThanOrEqual(box!.x);
  await page.waitForTimeout(300);
  expect(
    await page.locator(`.spot-marker[data-spot-id="${from}"]`).boundingBox(),
  ).toEqual(box);
  // The ring the keys are on says its name beside it, on the chart's rings
  // (2026-11-14): no other name stands on the map, and no pill.
  const on = page.locator(`.spot-marker[data-spot-id="${to}"]`);
  await expect(on.locator(".lt-ring")).toBeVisible();
  await expect(on.locator(".lt-lab")).toBeVisible();
  await expect(on.locator(".lt-pill")).toBeHidden();
  await expect(page.locator(".spot-marker .lt-lab:visible")).toHaveCount(1);

  // Tab leaves the lights in one press, and Shift+Tab comes back to that one.
  await page.keyboard.press("Tab");
  expect((await focused(page)).light).toBeNull();
  await page.keyboard.press("Shift+Tab");
  expect((await focused(page)).light).toBe(to);

  // Enter opens it: the scrub bar names it and its link is the page's, the
  // focus still on its light.
  const name = (await focused(page)).name.split(",")[0];
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`[?&]spot=${to}(&|$)`), {
    timeout: 30000,
  });
  await expect(chosenPlace(page)).toContainText(name, { timeout: 30000 });
  expect((await focused(page)).light).toBe(to);
  await expect(page.locator(".map-canvas.is-focus")).toHaveCount(1);

  // Escape leaves the lights for the chart, and lets go of nothing yet.
  await page.keyboard.press("Escape");
  await expect(page.locator(".maplibregl-canvas")).toBeFocused();
  await expect(page.locator(".map-canvas.is-focus")).toHaveCount(1);
  await expect(chosenPlace(page)).toBeVisible();
});

test("from far out the counties are one stop: the arrows walk them, and Enter goes in to one's spots", async ({
  page,
}) => {
  await page.goto("/?map");
  await lightsUp(page);
  const county = () =>
    page.evaluate(
      () => (document.activeElement as HTMLElement).dataset.county ?? null,
    );
  await expect(page.locator('.county[tabindex="0"]')).toHaveCount(1);
  await page.locator('.county[data-county="Donegal"]').focus();
  await page.keyboard.press("ArrowDown");
  expect(await county()).not.toBe("Donegal");
  expect(await county()).not.toBeNull();
  await page.keyboard.press("Tab");
  expect(await county()).toBeNull();
  await page.locator('.county[data-county="Kerry"]').focus();
  await page.keyboard.press("Enter");
  // In at its coast, the focus goes to a spot there.
  await expect(page.locator(".map-canvas.z-lo")).toHaveCount(0);
  await expect.poll(async () => (await focused(page)).light).not.toBeNull();
});

test("with no spot open, the first stop skips to the time too, and the wordmark and the search are the next presses", async ({
  page,
}) => {
  // The chart drawn twice.
  test.slow();
  await page.goto("/?map");
  await lightsUp(page);
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-skip-link]")).toHaveText("Skip to the time");
  await page.keyboard.press("Enter");
  await expect(timeSlider(page)).toBeFocused();
  // From the top, the wordmark on its pill is the first stop after it, and
  // the search's round button the next.
  await page.reload();
  await lightsUp(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    page
      .locator("[data-chart-tools]")
      .getByRole("link", { name: "wingfoil.ie, the Spot finder" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page
      .locator("[data-chart-tools]")
      .getByRole("button", { name: "Search spots" }),
  ).toBeFocused();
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
