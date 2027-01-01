import type { Locator, Page } from "@playwright/test";
import { CHART_CENTRE_KEY } from "../../src/lastView";
import { SAMPLE_CLOCK } from "../columns";
import { withTides } from "../tides";
import { AOIFE, CIAN } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * Events, against the real API: one is added from the Spot Finder's map, its
 * page opens over the map, somebody else finds it at its spot, says they are
 * going and adds photos, and it is taken down. The browser's clock is the
 * sample forecast's, and so is the API's for events (api.ts). After dark at
 * that hour, the finder opens on the next day, the 14th.
 */
async function finder(page: Page) {
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await withTides(page);
  // The map opens round where the full chart was last looked at: Brandon.
  await page.addInitScript(
    (key) => localStorage.setItem(key, '{"lat":52.27,"lon":-10.05}'),
    CHART_CENTRE_KEY,
  );
  await page.goto("/");
  await expect(menu(page)).toBeVisible();
}
const menu = (page: Page) => page.locator("[data-events-menu]");
const event = (page: Page) => page.locator("[data-event-page]");
/** Its picture, which opens whole. */
const whole = (page: Page) =>
  event(page).getByRole("button", { name: "See the whole picture" });
const stack = (page: Page) =>
  page.locator('[data-stack="spot:brandon"] .stack-press');

/** Its small row at the spot, pressed. */
async function open(page: Page, title: string) {
  // The stack's left end: the list opens over the rest of it.
  await stack(page).hover({ position: { x: 8, y: 20 } });
  await page
    .locator("[data-row^='events:']")
    .filter({ hasText: title })
    .click();
  await expect(event(page)).toContainText(title);
}

test("an event is added, shared, joined, hidden and taken down", async ({
  as,
  page,
}) => {
  test.slow();
  const title = unique("Beach clean");
  const aoife = await as(AOIFE);
  await finder(aoife);
  await menu(aoife).getByRole("button", { name: "Events" }).click();
  await aoife.getByRole("button", { name: "Add an event" }).click();
  const form = aoife.getByRole("dialog", { name: "Add an event" });
  const send = form.getByRole("button", { name: "Add to the map" });
  await expect(send).toBeDisabled();
  await form.getByLabel("Name").fill(title);
  await form.getByLabel("Kind").selectOption("cleanup");
  await form.getByLabel("Spot").selectOption("brandon");
  await form.getByLabel("From").fill("12:00");
  await form.getByLabel("To", { exact: true }).fill("11:00");
  await expect(send).toBeDisabled();
  await form.getByLabel("To", { exact: true }).fill("14:00");
  await form.getByLabel("Brand or club").fill("Halo");
  await send.click();

  // Its page opens over the map.
  await expect(aoife).toHaveURL(/\/event\/[0-9a-z]+$/);
  await expect(event(aoife)).toContainText(title);
  await expect(event(aoife)).toContainText("Mon 14 September, 12:00 to 14:00");
  await expect(event(aoife)).toContainText("Beach clean, by Halo");
  await event(aoife)
    .getByRole("button", { name: `Share ${title}` })
    .click();
  const picture = aoife.locator("[data-share-picture]");
  const id = await event(aoife).getAttribute("data-event-page");
  await expect(picture).toHaveAttribute("src", `/share/event/${id}.png`);
  await aoife.keyboard.press("Escape");
  await expect(picture).toHaveCount(0);
  // The wind in its hours, those lit among the day's.
  const forecast = event(aoife).locator("[data-event-forecast]");
  await expect(forecast.locator("[data-on]")).toHaveCount(2);
  await expect(forecast).toContainText("kn");
  // Every hour's wind is written, and the tide's high and low water.
  await expect(forecast.locator("[data-block-wind]").first()).toHaveText(
    /^\d+$/,
  );
  await expect(forecast.locator("[data-event-tide]")).toContainText(
    /High \d\d:\d\d, 4\.1 m/,
  );
  await expect(event(aoife).locator("[data-spot-picture]")).toBeVisible();
  // The arrow before its name is the one way back, and its name is over its
  // picture.
  await expect(aoife.locator('[data-view-switch="map"]')).toHaveCount(0);
  const top = async (part: Locator) => (await part.boundingBox())!.y;
  expect(
    await top(event(aoife).getByRole("heading", { level: 1 })),
  ).toBeLessThan(await top(event(aoife).locator("[data-spot-picture]")));
  await event(aoife).getByRole("link", { name: "Back", exact: true }).click();
  await expect(event(aoife)).toHaveCount(0);
  await expect(aoife).toHaveURL(/\/$/);

  // Its link is the same page for anybody, signed in or not.
  const sent = await (await page.request.get(`/event/${id}`)).text();
  expect(sent).toContain(`<title>${title}</title>`);
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await page.goto(`/event/${id}`);
  await expect(event(page)).toContainText(title);
  await expect(page.getByLabel("Add photos")).toHaveCount(0);
  // With nothing of the site's behind it, the way back is its spot.
  await event(page).getByRole("link", { name: "Back to Brandon" }).click();
  await expect(page).toHaveURL(/\/spot\/brandon$/);
  await page.goto("/event/0123456789abcdef");
  await expect(page.getByText("This event has been taken down")).toBeVisible();

  // Somebody else finds it at its spot, and is going.
  const cian = await as(CIAN);
  await finder(cian);
  await expect(stack(cian)).toBeVisible();
  const was = (await stack(cian).boundingBox())!;
  await open(cian, title);
  const going = event(cian).getByRole("button", { name: "I’m going" });
  await going.click();
  await expect(going).toHaveAttribute("aria-pressed", "true");
  await expect(event(cian)).toContainText("1 going");
  await expect(
    event(cian).getByRole("button", { name: "Take it down" }),
  ).toHaveCount(0);

  // Now they can add photos, and see one large.
  await event(cian)
    .getByLabel("Add photos")
    .setInputFiles([".e2e/public/icon-192.png", ".e2e/public/icon-512.png"]);
  await event(cian).getByRole("button", { name: "Photo 2 of 2" }).click();
  const large = cian.getByRole("dialog", { name: title });
  await expect(large).toContainText("2 of 2");
  await large.getByRole("button", { name: "Previous photo" }).click();
  await expect(large).toContainText("1 of 2");
  await large.getByRole("button", { name: "Remove this photo" }).click();
  await expect(large.getByRole("img")).toHaveCount(1);
  await cian.keyboard.press("Escape");
  await expect(large).toBeHidden();
  await expect(event(cian)).toBeVisible();

  // Back is the same place on the map, and there it can be hidden, for good.
  await cian.goBack();
  await expect(event(cian)).toHaveCount(0);
  const again = (await stack(cian).boundingBox())!;
  expect(Math.abs(again.x - was.x) + Math.abs(again.y - was.y)).toBeLessThan(2);
  await menu(cian).getByRole("button", { name: "Events" }).click();
  await cian.getByRole("switch", { name: "Events" }).click();
  await expect(stack(cian)).toHaveCount(0);
  await finder(cian);
  await menu(cian).getByRole("button", { name: "Events" }).click();
  await expect(cian.getByRole("switch", { name: "Events" })).not.toBeChecked();

  // Its organiser removes the photo, then takes the event down.
  await aoife.goto(`/event/${id}`);
  await expect(event(aoife)).toContainText("1 going");
  await event(aoife).getByRole("button", { name: "Photo 1 of 1" }).click();
  await aoife.getByRole("button", { name: "Remove this photo" }).click();
  await expect(aoife.getByRole("dialog")).toHaveCount(0);
  await expect(
    event(aoife).getByRole("button", { name: /^Photo/ }),
  ).toHaveCount(0);
  await event(aoife).getByRole("button", { name: "Take it down" }).click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it down" })
    .click();
  await expect(aoife.getByText("This event has been taken down")).toBeVisible();
  await finder(aoife);
  await expect(stack(aoife)).toHaveCount(0);
});

test("an event is added from its spot's page, on the day it shows", async ({
  as,
  page,
}) => {
  const title = unique("Sunday session");
  const aoife = await as(AOIFE);
  await aoife.clock.setFixedTime(SAMPLE_CLOCK);
  await aoife.goto("/spot/brandon");
  await aoife.locator("[data-day-card]").nth(2).click();
  await aoife.getByRole("tab", { name: "Social" }).click();
  await aoife.getByRole("button", { name: "Add an event" }).click();
  const form = aoife.getByRole("dialog", { name: "Add an event" });
  await expect(form.getByLabel("Spot")).toHaveValue("brandon");
  await expect(form.getByLabel("Day")).toHaveValue("2026-09-15");
  await expect(form.getByLabel("From")).toHaveValue("12:00");
  await form.getByLabel("Name").fill(title);
  await form.getByLabel("Kind").selectOption("session");
  await form
    .getByLabel("Add a picture or logo")
    .setInputFiles(".e2e/public/icon-512.png");
  await expect(form.locator("img")).toBeVisible();
  await form.getByRole("button", { name: "Add to the map" }).click();
  await expect(aoife).toHaveURL(/\/event\/[0-9a-z]+$/);
  await expect(event(aoife)).toContainText(title);
  await expect(event(aoife)).toContainText("Tue 15 September, 12:00 to 14:00");
  // Its picture is a square with its details beside it, and under that the
  // spot from above has the forecast beside it, out to the page's edge.
  const box = async (part: Locator) => (await part.boundingBox())!;
  const square = await box(whole(aoife));
  const facts = await box(event(aoife).getByText("Brandon Bay").first());
  const above = await box(event(aoife).locator("[data-spot-picture]"));
  const forecast = await box(event(aoife).locator("[data-event-forecast]"));
  const right = square.x + square.width;
  expect(Math.abs(square.width - square.height)).toBeLessThan(1);
  expect(facts.x).toBeGreaterThan(right);
  expect(facts.y).toBeLessThan(square.y + square.height);
  expect(above.y).toBeGreaterThan(square.y + square.height);
  expect(above.x).toBeCloseTo(square.x, 0);
  expect(forecast.y).toBeCloseTo(above.y, 0);
  expect(forecast.x).toBeGreaterThan(right);
  expect(forecast.x + forecast.width).toBeGreaterThan(
    aoife.viewportSize()!.width - 2 * square.x,
  );
  await whole(aoife).click();
  await expect(aoife.getByRole("dialog", { name: title })).toBeVisible();
  await aoife.keyboard.press("Escape");
  await expect(aoife.getByRole("dialog", { name: title })).toHaveCount(0);
  await expect(event(aoife)).toBeVisible();

  // Signed out, it is said beside the forecast and listed on the Social tab,
  // where the form waits for a sign-in.
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await page.goto("/spot/brandon");
  const next = page.locator("[data-next-event]");
  await expect(next).toContainText(title);
  // In a narrow window it is clear of the buttons on the right.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 900, height: 700 });
  const share = page.getByRole("main").getByRole("button", { name: /Share/ });
  await expect
    .poll(async () => {
      const [a, b] = [await next.boundingBox(), await share.boundingBox()];
      return a!.x + a!.width <= b!.x || a!.y >= b!.y + b!.height;
    })
    .toBe(true);
  await page.setViewportSize(size);
  await page.getByRole("tab", { name: "Social" }).click();
  const row = page.locator("[data-social] [data-event]");
  await expect(row.filter({ hasText: title })).toContainText(
    /Tue 15 Sept, 12:00.*kn/,
  );
  await page.getByRole("button", { name: "Add an event" }).click();
  await expect(page.getByRole("dialog", { name: "Add an event" })).toHaveCount(
    0,
  );

  // Opened from the spot, its way back is the spot, not the map: from the
  // spot's own address, and from the spot open over the map.
  const thereAndBack = async () => {
    await page.getByRole("tab", { name: "Social" }).click();
    await row.filter({ hasText: title }).click();
    await expect(event(page)).toContainText(title);
    await event(page).getByRole("link", { name: "Back", exact: true }).click();
    // On the tab it was left on.
    await expect(row.filter({ hasText: title })).toBeVisible();
    await expect(page).toHaveURL(/\/spot\/brandon/);
  };
  await page.goto("/spot/brandon");
  await thereAndBack();
  await page.goto("/");
  await expect(menu(page)).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("wingfoil:open", {
        detail: "/spot/brandon",
        cancelable: true,
      }),
    ),
  );
  await thereAndBack();
  // Loaded again over the map, its way back is still the spot.
  await row.filter({ hasText: title }).click();
  await expect(event(page)).toContainText(title);
  await page.reload();
  await event(page).getByRole("link", { name: "Back", exact: true }).click();
  await expect(row.filter({ hasText: title })).toBeVisible();

  await event(aoife).getByRole("button", { name: "Take it down" }).click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it down" })
    .click();
  await expect(aoife.getByText("This event has been taken down")).toBeVisible();
});
