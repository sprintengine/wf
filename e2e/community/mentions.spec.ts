import type { APIRequestContext, Page } from "@playwright/test";
import { AOIFE, CIAN } from "./people";
import { expect, test, unique } from "./fixtures";

/**
 * An @ in a comment, against the real API: the list it opens, what is posted,
 * and what somebody else sees and opens.
 */
const comments = (page: Page) => page.getByRole("region", { name: "Comments" });
const box = (page: Page) =>
  comments(page).getByRole("textbox", { name: "Your comment" });
const list = (page: Page) => page.getByRole("listbox", { name: "Mention" });

async function make(
  request: APIRequestContext,
  who: string,
  path: string,
  data: object,
) {
  const reply = await request.post(`/api${path}`, {
    headers: { Authorization: `Bearer dev:${who}` },
    data,
  });
  expect(reply.ok(), await reply.text()).toBe(true);
  return ((await reply.json()) as { id: string }).id;
}

async function open(page: Page, spot: string) {
  await page.goto(`/spot/${spot}#comments`);
  const button = comments(page).getByRole("button", {
    name: "Sign in to comment",
  });
  await expect(button.or(box(page))).toBeVisible({ timeout: 30000 });
  if (await button.isVisible()) await button.click();
  await expect(box(page)).toBeVisible();
}

test("an @ offers activities and events, and posts links to them", async ({
  as,
  page,
}) => {
  const { request } = page;
  const day = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10);
  const title = unique("Beach clean");
  const event = await make(request, CIAN, "/events", {
    kind: "cleanup",
    title,
    spotId: "brandon",
    day,
    from: "11:00",
    to: "14:00",
    by: null,
    details: "",
    photoKey: null,
  });
  // On the water by Dollymount, and its rider's alone.
  const ride = await make(request, AOIFE, "/sessions", {
    day: "2026-09-11",
    km: 18.2,
    minutes: 97,
    topKnots: 21,
    jibes: 7,
    published: false,
    onMap: false,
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

  const aoife = await as(AOIFE);
  let asked = 0;
  aoife.on("request", (r) => {
    if (r.url().endsWith("/api/comments/mentions")) asked++;
  });
  await open(aoife, "inch");
  expect(asked).toBe(0);
  await box(aoife).pressSequentially("Great day out: @11 sep");
  // Fri 11 Sept: found by any of its words.
  const own = list(aoife).getByRole("option", { name: /11 Sept/ });
  await expect(own.first()).toContainText("only you can see it");
  await own.first().click();
  await expect(box(aoife)).toHaveValue(/@.*11 Sept $/);
  await expect(list(aoife)).toHaveCount(0);

  // With the keyboard, and a backspace takes a name out whole.
  await box(aoife).pressSequentially("then @brandon b");
  await aoife.keyboard.press("Enter");
  await expect(box(aoife)).toHaveValue(/then @Brandon Bay $/);
  await aoife.keyboard.press("Backspace");
  await aoife.keyboard.press("Backspace");
  await expect(box(aoife)).toHaveValue(/then $/);
  await box(aoife).pressSequentially("@");
  await expect(list(aoife).getByRole("option").first()).toBeVisible();
  await aoife.keyboard.press("Escape");
  await expect(list(aoife)).toHaveCount(0);
  await box(aoife).pressSequentially(title.slice(0, 40));
  await list(aoife).getByRole("option", { name: title }).click();

  await comments(aoife).getByRole("button", { name: "Post comment" }).click();
  const ask = aoife.getByRole("dialog", { name: "Publish this activity?" });
  await expect(ask).toContainText("Only you can see");
  await ask.getByRole("button", { name: "Publish and post" }).click();
  const posted = comments(aoife)
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(posted.locator("a[data-mention]")).toHaveCount(2);
  await expect(box(aoife)).toHaveValue("");
  expect(asked).toBe(1);

  // Kept through a reload: the API is not asked again.
  await aoife.setViewportSize({ width: 390, height: 664 });
  await open(aoife, "inch");
  await box(aoife).pressSequentially("@");
  const first = list(aoife).getByRole("option").first();
  await expect(first).toBeVisible();
  // On a phone it stays clear of what is pinned at the top of the page.
  await expect
    .poll(() =>
      first.evaluate((el) => {
        const { x, y } = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(x + 20, y + 4));
      }),
    )
    .toBe(true);
  expect(asked).toBe(1);

  const cian = await as(CIAN);
  await open(cian, "inch");
  const read = comments(cian).getByRole("listitem").filter({ hasText: title });
  await expect(read.getByRole("link", { name: title })).toHaveAttribute(
    "href",
    `/event/${event}`,
  );
  await read.getByRole("link", { name: /11 Sept/ }).click();
  await expect(cian).toHaveURL(new RegExp(`/riders/.*activity=${ride}$`));
  await expect(cian.getByRole("dialog", { name: /11 Sept/ })).toBeVisible({
    timeout: 30000,
  });

  for (const [who, path] of [
    [CIAN, `/events/${event}`],
    [AOIFE, `/sessions/${ride}`],
  ]) {
    const gone = await request.delete(`/api${path}`, {
      headers: { Authorization: `Bearer dev:${who}` },
    });
    expect(gone.status()).toBe(204);
  }
});

test("an @ finds a member once they have commented, and not before", async ({
  as,
  page,
}) => {
  const joined = `new${Date.now().toString(36)}`;
  const aoife = await as(AOIFE);
  await open(aoife, "inch");
  await box(aoife).pressSequentially("@inch");
  await expect(list(aoife).getByRole("option").first()).toBeVisible();

  const headers = { Authorization: `Bearer dev:${joined}` };
  // Their first request makes them a member.
  const me = await page.request.get("/api/me", { headers });
  expect(me.ok(), await me.text()).toBe(true);
  /** The list Aoife's browser keeps is from before, and two minutes old. */
  const look = async () => {
    await box(aoife).fill("");
    await aoife.evaluate(() => {
      const key = "wingfoil:mentions.v1";
      const kept = JSON.parse(localStorage.getItem(key)!);
      kept.at -= 120000;
      localStorage.setItem(key, JSON.stringify(kept));
    });
    const answer = aoife.waitForResponse("**/api/comments/mentions");
    await box(aoife).pressSequentially(`@${joined}`);
    await (await answer).finished();
  };
  await look();
  await expect(list(aoife)).toHaveCount(0);

  const said = await page.request.post("/api/comments/spots/brandon", {
    headers,
    data: { body: "Hello" },
  });
  expect(said.ok(), await said.text()).toBe(true);
  await look();
  await list(aoife).getByRole("option", { name: joined }).click();
  await comments(aoife).getByRole("button", { name: "Post comment" }).click();
  const posted = comments(aoife)
    .getByRole("listitem")
    .filter({ hasText: joined });
  // Their own name leads to their own page, and a rider's to theirs, though
  // they have published nothing.
  await expect(posted.getByRole("link", { name: AOIFE })).toHaveAttribute(
    "href",
    `/riders/${AOIFE}`,
  );
  await posted.getByRole("link", { name: joined }).click();
  await expect(aoife).toHaveURL(new RegExp(`/riders/${joined}$`));
  await expect(
    aoife.getByRole("heading", { level: 1, name: joined }),
  ).toBeVisible({ timeout: 30000 });
});
