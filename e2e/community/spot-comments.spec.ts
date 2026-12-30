import type { Page } from "@playwright/test";
import { AOIFE, CIAN, STAFF } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * The comments at the foot of a spot's page, against the real API: read by
 * anyone, written by a member, reported by another, and settled by the team.
 */
const comments = (page: Page) => page.getByRole("region", { name: "Comments" });
const one = (page: Page, text: string) =>
  comments(page).getByRole("listitem").filter({ hasText: text });

async function open(page: Page, spot: string, signIn = true) {
  await page.goto(`/spot/${spot}`);
  await expect(comments(page)).toBeVisible({ timeout: 30000 });
  if (!signIn) return;
  // The page loads the sign-in when it is asked for, and by itself on a
  // device that has signed in before.
  const button = comments(page).getByRole("button", {
    name: "Sign in to comment",
  });
  const box = comments(page).getByRole("textbox", { name: "Your comment" });
  await expect(button.or(box)).toBeVisible();
  if (await button.isVisible()) await button.click();
  await expect(box).toBeVisible();
}

test("a member comments, everyone reads it, and its author deletes it", async ({
  page,
  as,
}) => {
  const text = unique("Park at the far end, the near one floods");
  const aoife = await as(AOIFE);
  await open(aoife, "brandon");
  await comments(aoife)
    .getByRole("textbox", { name: "Your comment" })
    .fill(text);
  await comments(aoife).getByRole("button", { name: "Post comment" }).click();
  await expect(one(aoife, text)).toContainText(/aoife.*Today/);
  await expect(
    comments(aoife).getByRole("textbox", { name: "Your comment" }),
  ).toHaveValue("");

  // Signed out, it can be read and nothing more.
  await open(page, "brandon", false);
  await expect(one(page, text)).toBeVisible();
  await expect(one(page, text).getByRole("button")).toHaveCount(0);
  await expect(
    comments(page).getByRole("button", { name: "Sign in to comment" }),
  ).toBeEnabled();

  await one(aoife, text)
    .getByRole("button", { name: "Delete your comment" })
    .click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(one(aoife, text)).toHaveCount(0);
  await page.reload();
  await expect(comments(page)).toBeVisible({ timeout: 30000 });
  await expect(one(page, text)).toHaveCount(0);
});

test("a comment is reported, and the team sees it from any spot and removes it", async ({
  as,
}) => {
  const text = unique("Buy cheap wings here");
  const aoife = await as(AOIFE);
  await open(aoife, "dollymount");
  await comments(aoife)
    .getByRole("textbox", { name: "Your comment" })
    .fill(text);
  await comments(aoife).getByRole("button", { name: "Post comment" }).click();
  await expect(one(aoife, text)).toBeVisible();

  const cian = await as(CIAN);
  await open(cian, "dollymount");
  await one(cian, text)
    .getByRole("button", { name: /^Report/ })
    .click();
  await cian
    .getByRole("dialog")
    .getByRole("button", { name: "Report", exact: true })
    .click();
  await expect(cian.getByRole("dialog")).toHaveCount(0);

  const staff = await as(STAFF);
  await open(staff, "brandon");
  await comments(staff)
    .getByRole("link", { name: /^Dollymount/ })
    .click();
  await expect(one(staff, text)).toContainText("Reported once", {
    timeout: 30000,
  });
  await one(staff, text)
    .getByRole("button", { name: /^Delete/ })
    .click();
  await staff
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(one(staff, text)).toHaveCount(0);
});

test("a member changes the nickname on their comments", async ({ as }) => {
  const text = unique("Good at low tide");
  const page = await as("niamh");
  await open(page, "brandon");
  await comments(page)
    .getByRole("textbox", { name: "Your comment" })
    .fill(text);
  await comments(page).getByRole("button", { name: "Post comment" }).click();
  await expect(one(page, text)).toContainText("niamh");
  await comments(page).getByRole("button", { name: "Your nickname" }).click();
  await page
    .getByRole("textbox", { name: "Nickname" })
    .fill("Niamh on the foil");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(one(page, text)).toContainText("Niamh on the foil");
});
