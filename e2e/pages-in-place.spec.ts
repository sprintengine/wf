import { expect, test, type Page } from "./fixtures";

/**
 * Every section is drawn in place of the last one (src/PagesOverMap.tsx): a
 * link never loads the site again, whichever page it was opened at.
 */

/** Marks the document, so that one loaded afresh is told from the one kept. */
const mark = (page: Page) =>
  page.evaluate(() => void ((window as { __kept?: boolean }).__kept = true));
const kept = (page: Page) =>
  page.evaluate(() => (window as { __kept?: boolean }).__kept === true);

/** Follows a link to `href`, as any on the page would be. */
async function follow(page: Page, href: string) {
  await page.evaluate((to) => {
    const link = document.createElement("a");
    link.href = to;
    document.body.append(link);
    link.click();
    link.remove();
  }, href);
}

const heading = (page: Page) => page.locator("h1:visible, h2:visible").first();

const SECTIONS = [
  "/market",
  "/community",
  "/leaderboards",
  "/notifications",
  "/points",
  "/track",
  "/add-webcam",
  "/stars",
];

test("from the map, every section opens without loading the site again", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await mark(page);
  for (const to of SECTIONS) {
    await follow(page, to);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await expect(page.locator("[data-page-outline]:visible")).toHaveCount(0);
    await expect(heading(page)).toBeVisible();
    await expect(page.getByText("This page didn’t load")).toHaveCount(0);
  }
  // And one press of the wordmark is the list again, as it was.
  await follow(page, "/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  expect(await kept(page)).toBe(true);
});

test("a page loaded at its own address brings the map the first time it is asked for", async ({
  page,
}) => {
  await page.goto("/market");
  await expect(heading(page)).toBeVisible();
  await mark(page);
  await follow(page, "/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/market$/);
  await expect(heading(page)).toBeVisible();
  await page.goForward();
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  expect(await kept(page)).toBe(true);
});

test("a section's own links are counted on the way back to the map", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await mark(page);
  await follow(page, "/market");
  await page.getByRole("link", { name: /^Sell/ }).first().click();
  await expect(page).toHaveURL(/\/market\/sell$/);
  // The section's own front page, from a link that is not one of its own.
  await follow(page, "/market");
  await expect(
    page.getByRole("heading", { name: "Marketplace", level: 1 }),
  ).toBeVisible();
  // Escape does not leave a section in which something may be being written.
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/market$/);
  await follow(page, "/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  expect(await kept(page)).toBe(true);
});

test("a page's outline stands while its code is on its way", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/assets\/PointsPage-[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await follow(page, "/points");
  await expect(page.locator("[data-page-outline]:visible")).toBeVisible();
  release();
  await expect(heading(page)).toBeVisible();
  await expect(page.locator("[data-page-outline]:visible")).toHaveCount(0);
});

test("a finger going down on a link asks for the page's code", async ({
  page,
}) => {
  await page.goto("/stars");
  await expect(heading(page)).toBeVisible();
  const asked = page.waitForRequest(/\/assets\/PointsPage-[^/]*\.js$/);
  await page.evaluate(() => {
    const link = document.createElement("a");
    link.href = "/points";
    document.body.append(link);
    link.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
    );
  });
  await asked;
  await expect(page).toHaveURL(/\/stars$/);
});

test("a page whose file a release has replaced is loaded afresh", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("[data-spot-card]").first()).toBeVisible();
  await mark(page);
  let missing = true;
  await page.route(/\/assets\/PointsPage-[^/]*\.js$/, (route) =>
    missing ? route.fulfill({ status: 404 }) : route.continue(),
  );
  await page.exposeFunction("__released", () => void (missing = false));
  await page.addInitScript(() =>
    (window as unknown as { __released(): void }).__released(),
  );
  await follow(page, "/points");
  await expect(heading(page)).toBeVisible();
  await expect(page.getByText("This page didn’t load")).toHaveCount(0);
  expect(await kept(page)).toBe(false);
});
