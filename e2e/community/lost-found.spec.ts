import type { Page } from "@playwright/test";
import { AOIFE, CIAN } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * Lost and found, against the real API: a find whose details are kept back, a
 * loss it may match, and the two people put in touch by a yes.
 */
const PATH = "/lost-and-found";
const card = (page: Page, text: string) =>
  page.locator("[data-report]").filter({ hasText: text }).first();

const spotFilter = (page: Page) =>
  page.getByRole("region", { name: "Reports" }).getByLabel("Spot");

/** Fills the dialog a report is made in. */
async function report(
  page: Page,
  { button, item, details }: { button: string; item: string; details: string },
) {
  await page.getByRole("button", { name: button }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("What it is").selectOption(item);
  await dialog.getByLabel("Spot").selectOption("dollymount");
  await dialog.getByLabel("Describe it").fill(details);
  return dialog;
}

test("a wing is found, its owner describes it, and a yes puts them in touch", async ({
  page,
  as,
}) => {
  const secret = unique("Red with a patch by the strut");
  const claim = unique("Mine is red, patched by the strut");

  const aoife = await as(AOIFE);
  await aoife.goto(PATH);
  const found = await report(aoife, {
    button: "I found something",
    item: "wing",
    details: secret,
  });
  // A wing is worth keeping back, and the finder can say otherwise.
  await expect(found.getByRole("checkbox")).toBeChecked();
  await found.getByRole("button", { name: "Post", exact: true }).click();
  await expect(card(aoife, secret)).toContainText(
    "Only you can see the details",
  );
  const id = await card(aoife, secret).getAttribute("data-report");

  // Signed out: that there is one, and nothing of what was kept back.
  await page.goto(`${PATH}/${id}`);
  const seen = page.locator(`[data-report="${id}"]`);
  await expect(seen).toContainText("Wing found");
  await expect(seen).toContainText("Dollymount");
  await expect(seen).toContainText("Some details are kept back");
  await expect(page.getByText(secret)).toHaveCount(0);
  // Nor has what a chat is sent of its link.
  const sent = await (await page.request.get(`${PATH}/${id}`)).text();
  expect(sent).toContain("<title>Wing found at Dollymount</title>");
  expect(sent).not.toContain(secret);
  await seen.getByRole("button", { name: "Share Wing found" }).click();
  await expect(page.locator("[data-share-picture]")).toHaveAttribute(
    "src",
    `/share/lost-found/${id}.png`,
  );
  await page.keyboard.press("Escape");

  // Its owner reports the loss, and is shown the find.
  const cian = await as(CIAN);
  await cian.goto(PATH);
  const lost = await report(cian, {
    button: "I lost something",
    item: "wing",
    details: unique("My red wing"),
  });
  await expect(lost.getByRole("checkbox")).not.toBeChecked();
  await lost.getByRole("button", { name: "Post", exact: true }).click();
  const match = cian.locator(`[data-matches] [data-report="${id}"]`).first();
  await match.getByRole("button", { name: "It’s mine" }).click();
  const dialog = cian.getByRole("dialog");
  await dialog.getByLabel("Describe yours").fill(claim);
  await dialog.getByLabel("Your email address").fill("cian@example.com");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(cian.getByText("Waiting for the finder")).toBeVisible();

  // The finder reads it, sees no address, and says yes.
  await aoife.goto(`${PATH}/${id}`);
  await expect(aoife.getByText(claim)).toBeVisible();
  await expect(aoife.getByText("cian@example.com")).toHaveCount(0);
  await aoife.getByRole("button", { name: "Yes, that’s it" }).click();
  const share = aoife.getByRole("dialog");
  await share.getByLabel("Your email address").fill("finder@example.com");
  await share.getByRole("button", { name: "Share" }).click();
  await expect(
    aoife.getByRole("link", { name: "cian@example.com" }),
  ).toBeVisible();

  await cian.reload();
  await expect(
    cian.getByRole("link", { name: "finder@example.com" }),
  ).toBeVisible();
  await expect(card(cian, secret)).toBeVisible();

  // Off the list for everyone else.
  await page.goto(`${PATH}/${id}`);
  await expect(page.getByRole("alert")).toHaveText(
    "That report has been taken down.",
  );
});

test("a link opens the form for something lost, at its spot", async ({
  as,
}) => {
  const page = await as(CIAN);
  await page.goto(`${PATH}?new=lost&spot=keel`);
  const dialog = page.getByRole("dialog", { name: "What did you lose?" });
  await expect(dialog.getByLabel("Spot")).toHaveValue("keel");
  await expect(dialog.getByLabel("Lost on or after")).toBeVisible();
});

test("a report is found from its spot's page and taken down by its author", async ({
  page,
  as,
}) => {
  const text = unique("Blue leash, left on the wall");
  const aoife = await as(AOIFE);
  await aoife.goto(PATH);
  const dialog = await report(aoife, {
    button: "I found something",
    item: "leash",
    details: text,
  });
  // Nobody would claim a leash that isn't theirs: open unless asked.
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Post", exact: true }).click();
  await expect(card(aoife, text)).toBeVisible();

  await page.goto("/spot/dollymount#social");
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Lost and found/ })
    .click({ timeout: 30000 });
  await expect(spotFilter(page)).toHaveValue("dollymount");
  await expect(card(page, text)).toBeVisible();

  await card(aoife, text).getByRole("button", { name: "Take down" }).click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take down" })
    .click();
  await expect(card(aoife, text)).toHaveCount(0);
  await page.reload();
  await expect(spotFilter(page)).toHaveValue("dollymount");
  await expect(card(page, text)).toHaveCount(0);
});
