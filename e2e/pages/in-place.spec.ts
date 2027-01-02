import { expect, test } from "@playwright/test";
import { sessionRead, visitor } from "./clerk";

/**
 * The sign-in may stand once in a page, and its real package throws where it
 * stands twice. A section with one of its own takes it from the map it is
 * opened over (shared/web/account.ts), and the map has it back after.
 */
test("signed in, a section opened from the map takes the sign-in and gives it back", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await visitor(page, true);
  await page.goto("/");
  await sessionRead(page);
  await expect(page.locator("[data-account-face]:visible").first()).toBeVisible(
    { timeout: 30000 },
  );
  const follow = (href: string) =>
    page.evaluate((to) => {
      const link = document.createElement("a");
      link.href = to;
      document.body.append(link);
      link.click();
      link.remove();
    }, href);
  for (const to of [
    "/market/me",
    "/community",
    "/leaderboards",
    "/add-webcam",
    "/",
    "/market",
    "/",
  ]) {
    await follow(to);
    await expect(page.locator("[data-page-outline]:visible")).toHaveCount(0);
    await expect(
      page.locator("[data-account-face]:visible").first(),
    ).toBeVisible();
    await expect(page.getByText("This page didn’t load")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
