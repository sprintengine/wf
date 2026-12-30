import type { APIRequestContext, Page } from "@playwright/test";
import { dublinDate } from "../../spot/web/spot";
import { AOIFE, CIAN, STAFF } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * Comments on everything that is not a spot (spot-comments.spec.ts), against
 * the real API: a lost thing and a listing have them on their own
 * pages.
 */
const SLOW = { timeout: 30000 };

async function post(
  request: APIRequestContext,
  who: string,
  path: string,
  data: object,
) {
  const reply = await request.post(`/api${path}`, {
    headers: { Authorization: `Bearer dev:${who}` },
    data,
  });
  expect(reply.ok(), `${path}: ${await reply.text()}`).toBe(true);
  return ((await reply.json()) as { id: string }).id;
}

const comments = (page: Page) => page.getByRole("region", { name: "Comments" });
const box = (page: Page) =>
  comments(page).getByRole("textbox", { name: "Your comment" });

/** Writes one, signing in first where the page has not yet. */
async function say(page: Page, text: string) {
  const signIn = comments(page).getByRole("button", {
    name: "Sign in to comment",
  });
  await expect(signIn.or(box(page))).toBeVisible(SLOW);
  if (await signIn.isVisible()) await signIn.click();
  await box(page).fill(text);
  await comments(page).getByRole("button", { name: "Post comment" }).click();
  await expect(
    comments(page).getByRole("listitem").filter({ hasText: text }),
  ).toBeVisible();
}

/** Nothing on the page is wider than the window it is in. */
const fits = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);

const addListing = (request: APIRequestContext) =>
  post(request, AOIFE, "/market/listings", {
    title: "Five metre wing",
    description: "Two seasons of use, no repairs.",
    category: "wing",
    condition: "good",
    priceCents: 50000,
    currency: "EUR",
    county: "Kerry",
    photos: [],
  });

test("a listing has its comments on its page", async ({ as, page }) => {
  const headers = { Authorization: `Bearer dev:${AOIFE}` };
  const profile = await page.request.put("/api/market/me", {
    headers,
    data: {
      displayName: AOIFE,
      county: "Kerry",
      contactEmail: "aoife@example.com",
    },
  });
  expect(profile.ok(), await profile.text()).toBe(true);
  const id = await addListing(page.request);
  const cian = await as(CIAN);
  await cian.goto(`/market/listing/${id}`);
  await say(cian, "Does it come with the bag?");
  await page.goto(`/market/listing/${id}`);
  await expect(comments(page)).toContainText(
    "Does it come with the bag?",
    SLOW,
  );
  await fits(page);
});

test("a lost thing has its comments on its page, for members to write", async ({
  as,
  page,
}) => {
  const today = dublinDate(Date.now());
  const id = await post(page.request, AOIFE, "/lost-found", {
    kind: "lost",
    item: "board",
    spotId: "tramore",
    from: today,
    to: today,
    hidden: false,
    details: unique("Blue, 90 litres"),
    photoKey: null,
  });
  const cian = await as(CIAN);
  await cian.goto(`/lost-and-found/${id}`);
  await expect(comments(cian)).toContainText("Your nickname is shown", SLOW);
  await say(cian, "Saw one by the slip at noon");
  await fits(cian);

  // The team is told of a reported one from wherever they are.
  const { comments: said } = (await (
    await page.request.get(`/api/comments/lost-found/${id}`)
  ).json()) as { comments: { id: string }[] };
  await page.request.post(`/api/comments/${said[0].id}/report`, {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
  });
  const team = await as(STAFF);
  await team.goto("/spot/brandon");
  const signIn = comments(team).getByRole("button", {
    name: "Sign in to comment",
  });
  await expect(signIn.or(box(team))).toBeVisible(SLOW);
  if (await signIn.isVisible()) await signIn.click();
  await expect(
    comments(team).getByRole("link", { name: /^Board lost/ }),
  ).toHaveAttribute("href", `/lost-and-found/${id}#comments`);

  // Off the maps the other specs read.
  const gone = await page.request.delete(`/api/lost-found/${id}`, {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
  });
  expect(gone.status()).toBe(204);
});
