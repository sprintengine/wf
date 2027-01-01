import type { Page } from "@playwright/test";
import { AOIFE, CIAN, STAFF } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * The comments on a spot's Social tab, against the real API: read by
 * anyone, written by a member, reported by another, and settled by the team.
 */
const comments = (page: Page) => page.getByRole("region", { name: "Comments" });
const one = (page: Page, text: string) =>
  comments(page).getByRole("listitem").filter({ hasText: text });

async function open(page: Page, spot: string, signIn = true) {
  await page.goto(`/spot/${spot}#comments`);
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

test("the forecast says what is new on the Social tab, until it is looked at", async ({
  page,
  as,
}) => {
  const text = unique("Weed on the slip");
  const sent = await page.request.post("/api/comments/spots/inch", {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
    data: { body: text },
  });
  expect(sent.ok(), await sent.text()).toBe(true);
  const cian = await as(CIAN);
  await cian.goto("/spot/inch");
  const tab = (name: string) => cian.getByRole("tab", { name });
  await expect(tab("Social")).toContainText(/\d+ new/, { timeout: 30000 });
  await expect(tab("Forecast")).toHaveAttribute("aria-selected", "true");
  await expect(comments(cian)).toHaveCount(0);

  // The row at the foot opens it as the tab does.
  await cian.getByRole("button", { name: /^Social.*comment/ }).click();
  await expect(one(cian, text)).toBeVisible();
  await expect(cian).toHaveURL(/\/spot\/inch#social$/);
  await cian.reload();
  await expect(one(cian, text)).toBeVisible({ timeout: 30000 });
  await tab("Forecast").click();
  await expect(cian).toHaveURL(/\/spot\/inch$/);
  await expect(comments(cian)).toHaveCount(0);
  await expect(tab("Social")).not.toContainText("new");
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

test("someone without a nickname is asked for one as they post, once", async ({
  as,
}) => {
  for (const [name, called] of [
    ["niamh", "Niamh on the foil"],
    ["oisin", null],
  ] as const) {
    const page = await as(name);
    const headers = { Authorization: `Bearer dev:${name}` };
    const me = await (await page.request.get("/api/me", { headers })).json();
    // What the API calls a member whose sign-in came with no username.
    const nameless = await page.request.put("/api/me", {
      headers,
      data: { ...me, displayName: "Rider 4821" },
    });
    expect(nameless.ok()).toBe(true);

    const text = unique("Good at low tide");
    await open(page, "brandon");
    const post = async (words: string) => {
      await comments(page)
        .getByRole("textbox", { name: "Your comment" })
        .fill(words);
      await comments(page)
        .getByRole("button", { name: "Post comment" })
        .click();
    };
    await post(text);
    const ask = page.getByRole("dialog", { name: "Set a nickname?" });
    await expect(ask).toContainText("Rider 4821");
    await expect(one(page, text)).toHaveCount(0);
    if (called) {
      await ask.getByRole("textbox", { name: "Nickname" }).fill(called);
      await ask.getByRole("button", { name: "Save and post" }).click();
    } else await ask.getByRole("button", { name: "Skip" }).click();
    await expect(one(page, text)).toContainText(called ?? "Rider 4821");

    const next = unique("Better at high tide");
    await post(next);
    await expect(one(page, next)).toContainText(called ?? "Rider 4821");
  }
});
