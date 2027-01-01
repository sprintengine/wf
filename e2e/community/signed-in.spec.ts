import type { Page } from "@playwright/test";
import { AOIFE } from "./people";
import { partList } from "../fixtures";
import { expect, test } from "./fixtures";

/**
 * Who is signed in shows on every page but the chart, beside the menu button, and is the way
 * to their account (ui/AccountFace.tsx).
 */
const SLOW = { timeout: 30000 };
const face = (page: Page) =>
  page.getByRole("link", { name: `Your account, ${AOIFE}` });

test("who is signed in is on every page, over the finder's map too, and so is the way in", async ({
  as,
  page,
}) => {
  test.setTimeout(120000);
  const aoife = await as(AOIFE);
  // A section with a sign-in of its own is where this device first hears of one.
  await aoife.goto("/community");
  await expect(face(aoife)).toBeVisible(SLOW);
  for (const width of [1440, 390])
    for (const path of [
      "/",
      "/spot/brandon",
      "/stars",
      "/ai",
      "/privacy",
      "/market",
      "/lost-and-found",
    ]) {
      await aoife.setViewportSize({ width, height: 844 });
      await aoife.goto(path);
      await expect(face(aoife), `${path} at ${width}`).toBeVisible(SLOW);
      expect(
        await aoife.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        `${path} at ${width}`,
      ).toBeLessThanOrEqual(0);
    }
  // In the menu's head as well, and through to their own page.
  await aoife.goto("/spot/brandon");
  await aoife.getByRole("button", { name: "Site menu" }).click();
  await aoife
    .getByRole("dialog", { name: "Site menu" })
    .getByRole("link", { name: `Your account, ${AOIFE}` })
    .click();
  await expect(aoife).toHaveURL(/\/account$/, SLOW);
  // A phone's is the list, and General the first of its parts.
  await partList(aoife, "Your account").getByText("General").click();
  await expect(aoife.getByRole("button", { name: "Sign out" })).toBeVisible();

  // A reader who is signed out has the way in at the same place.
  for (const path of ["/", "/spot/brandon", "/community", "/stars"]) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
      path,
    ).toBeVisible(SLOW);
    await expect(page.locator("[data-account-face]")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      path,
    ).toBeLessThanOrEqual(0);
  }
  // Pressed, it loads the sign-in, which finds who they are.
  await page.goto("/spot/brandon");
  await page.evaluate(
    (name) => localStorage.setItem("wingfoil:dev-user", name),
    AOIFE,
  );
  await page.getByRole("button", { name: "Site menu" }).click();
  await page
    .getByRole("dialog", { name: "Site menu" })
    .getByRole("button", { name: "Sign in" })
    .click();
  await expect(page.getByRole("dialog", { name: "Site menu" })).toHaveCount(0);
  await expect(face(page)).toBeVisible(SLOW);
});

test("the map's buttons are where the list's are, and a spot's card covers none", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  const at = async (name: string) =>
    (await page.getByRole("button", { name, exact: true }).boundingBox())!;
  const names = ["Search spots", "Site menu"];
  await expect(page.locator(".chart-tools")).toBeVisible(SLOW);
  await expect(
    page.getByRole("link", { name: "wingfoil.ie, the Spot finder" }),
  ).toHaveCount(0);
  const map = await Promise.all(names.map(at));
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.locator(".chart-tools")).toHaveCount(0);
  const list = await Promise.all(names.map(at));
  for (const [i, box] of map.entries()) {
    expect(Math.abs(box.x - list[i].x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y - list[i].y)).toBeLessThanOrEqual(1);
  }

  // Back on the map with a card open, the menu is still there to press.
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.getByRole("button", { name: "Search spots" }).click();
  await page.getByRole("combobox", { name: "Search spots" }).fill("dollym");
  await page.locator('[data-spot-option="dollymount"]').click();
  await expect(page.locator("[data-spot-peek]")).toBeVisible(SLOW);
  await expect(page.locator("[data-locate]")).toBeHidden();
  await page.getByRole("button", { name: "Site menu" }).click();
  await expect(page.getByRole("dialog", { name: "Site menu" })).toBeVisible();
});
