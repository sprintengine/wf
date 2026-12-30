import type { Page } from "@playwright/test";
import { CHART_CENTRE_KEY } from "../../src/lastView";
import { SAMPLE_CLOCK } from "../columns";
import { AOIFE, CIAN } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * Events on the Spot Finder's map, against the real API: one is added, it stands at
 * its spot with a card, somebody else says they are going, and it is taken
 * down. The browser's clock is the sample forecast's, and so is the API's for
 * events (api.ts).
 */
// After dark at that hour, the finder opens on the next day, the 14th.
async function finder(page: Page) {
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  // The map opens round where the full chart was last looked at: Brandon.
  await page.addInitScript(
    (key) => localStorage.setItem(key, '{"lat":52.27,"lon":-10.05}'),
    CHART_CENTRE_KEY,
  );
  await page.goto("/");
  await expect(page.locator("[data-events-menu]")).toBeVisible();
}
const menu = (page: Page) => page.locator("[data-events-menu]");
const card = (page: Page) => page.locator("[data-event-card]");
const stack = (page: Page) =>
  page.locator('[data-stack="spot:brandon"] .stack-press');

test("an event is added, shared, joined, hidden and taken down", async ({
  as,
  page,
}) => {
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
  await expect(form).toBeHidden();
  await expect(card(aoife)).toContainText(title);
  await expect(card(aoife)).toContainText("Beach clean, Mon 14 September");
  await expect(card(aoife)).toContainText("By Halo");

  // Its link opens the map on it for anybody, signed in or not.
  await card(aoife)
    .getByRole("button", { name: `Share ${title}` })
    .click();
  const picture = aoife.locator("[data-share-picture]");
  await expect(picture).toBeVisible();
  const id = await card(aoife).getAttribute("data-event-card");
  await expect(picture).toHaveAttribute("src", `/share/event/${id}.png`);
  await aoife.keyboard.press("Escape");
  await expect(picture).toHaveCount(0);
  const sent = await (await page.request.get(`/event/${id}`)).text();
  expect(sent).toContain(`<title>${title}</title>`);
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await page.goto(`/event/${id}`);
  await expect(card(page)).toContainText(title);
  await expect(card(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/event/0123456789abcdef");
  await expect(page.getByText("This event has been taken down")).toBeVisible();

  await aoife.keyboard.press("Escape");
  await expect(card(aoife)).toHaveCount(0);

  // Somebody else finds it at its spot, and is going.
  const cian = await as(CIAN);
  await finder(cian);
  // Its left end: the list opens over the rest of it.
  await stack(cian).hover({ position: { x: 8, y: 20 } });
  await cian
    .locator("[data-row^='events:']")
    .filter({ hasText: title })
    .click();
  const going = card(cian).getByRole("button", { name: "I’m going" });
  await going.click();
  await expect(going).toHaveAttribute("aria-pressed", "true");
  await expect(card(cian)).toContainText("1 going");

  // Now they can add photos, and see one large.
  await card(cian)
    .getByLabel("Add photos")
    .setInputFiles([".e2e/public/icon-192.png", ".e2e/public/icon-512.png"]);
  await card(cian).getByRole("button", { name: "Photo 2 of 2" }).click();
  const large = cian.getByRole("dialog", { name: title });
  await expect(large).toContainText("2 of 2");
  await large.getByRole("button", { name: "Previous photo" }).click();
  await expect(large).toContainText("1 of 2");
  await large.getByRole("button", { name: "Remove this photo" }).click();
  await expect(large.getByRole("img")).toHaveCount(1);
  await cian.keyboard.press("Escape");
  await expect(large).toBeHidden();
  await expect(card(cian)).toBeVisible();
  await expect(
    card(cian).getByRole("button", { name: "Take it down" }),
  ).toHaveCount(0);

  // Hidden, and still hidden on the next visit.
  await menu(cian).getByRole("button", { name: "Events" }).click();
  await cian.getByRole("switch", { name: "Events" }).click();
  await expect(card(cian)).toHaveCount(0);
  await expect(stack(cian)).toHaveCount(0);
  await finder(cian);
  await menu(cian).getByRole("button", { name: "Events" }).click();
  await expect(cian.getByRole("switch", { name: "Events" })).not.toBeChecked();

  // Its author takes it down.
  await finder(aoife);
  await stack(aoife).hover({ position: { x: 8, y: 20 } });
  await aoife
    .locator("[data-row^='events:']")
    .filter({ hasText: title })
    .click();
  await expect(card(aoife)).toContainText("1 going");
  // Its organiser can remove anybody's photo.
  await card(aoife).getByRole("button", { name: "Photo 1 of 1" }).click();
  await aoife.getByRole("button", { name: "Remove this photo" }).click();
  await expect(aoife.getByRole("dialog")).toHaveCount(0);
  await expect(card(aoife).getByRole("button", { name: /^Photo/ })).toHaveCount(
    0,
  );
  await card(aoife).getByRole("button", { name: "Take it down" }).click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it down" })
    .click();
  await expect(card(aoife)).toHaveCount(0);
  await expect(stack(aoife)).toHaveCount(0);
});
