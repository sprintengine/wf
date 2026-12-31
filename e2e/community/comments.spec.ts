import type { APIRequestContext, Page } from "@playwright/test";
import { sharedSessionHref } from "../../force5/src/siteNav";
import { SAMPLE_CLOCK } from "../columns";
import { dublinDate } from "../../spot/web/spot";
import { AOIFE, CIAN, STAFF } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * Comments on everything that is not a spot (spot-comments.spec.ts), against
 * the real API: an event, an activity, a lost thing and a listing have
 * them on their own pages, and an activity in its rider's dashboard too.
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
  await team.goto("/spot/brandon#comments");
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

test("an event has its comments on its page", async ({ as, page }) => {
  const id = await post(page.request, AOIFE, "/events", {
    kind: "cleanup",
    title: unique("Beach clean"),
    spotId: "tramore",
    day: "2026-09-14",
    from: "11:00",
    to: "14:00",
    by: null,
    details: "",
    photoKey: null,
  });
  const cian = await as(CIAN);
  for (const reader of [cian, page])
    await reader.clock.setFixedTime(SAMPLE_CLOCK);
  await cian.goto(`/event/${id}`);
  await say(cian, "Is there parking for a van?");
  await fits(cian);
  await page.goto(`/event/${id}`);
  await expect(comments(page)).toContainText(
    "Is there parking for a van?",
    SLOW,
  );
  const gone = await page.request.delete(`/api/events/${id}`, {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
  });
  expect(gone.status()).toBe(204);
});

test("an activity has its comments on its page, and where its rider keeps it", async ({
  as,
  page,
}) => {
  const id = await post(page.request, AOIFE, "/sessions", {
    day: "2026-09-12",
    km: 21.4,
    minutes: 131,
    topKnots: 22,
    jibes: 9,
    published: true,
    onMap: true,
    lines: [
      {
        band: 1,
        points: Array.from({ length: 30 }, (_, i) => [
          -6.13 + i * 0.0008,
          53.355 + (i % 5) * 0.0006,
        ]),
      },
    ],
  });
  const cian = await as(CIAN);
  await cian.goto(sharedSessionHref(id));
  await say(cian, "Lovely line out past the wall");
  await fits(cian);

  const aoife = await as(AOIFE);
  await aoife.goto("/dashboard");
  await aoife
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await aoife
    .locator("[data-ride]")
    .filter({ hasText: "12 Sept" })
    .first()
    .click(SLOW);
  await expect(comments(aoife)).toContainText("Lovely line out past the wall");

  const gone = await page.request.delete(`/api/sessions/${id}`, {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
  });
  expect(gone.status()).toBe(204);
});
