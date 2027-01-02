import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test, unique } from "./fixtures";

/**
 * Notifications, against the real API: a reply and an event at a favourite
 * spot, under the bell and on their page, and what is told of in Settings. Who
 * is told of what is tested in notifications/api/router.test.ts. The API
 * outlives a test, so each has people of its own.
 */
const SLOW = { timeout: 30000 };
/** From one of the browser makers' services, or the API would not keep it. */
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/e2e";

const call = async (
  request: APIRequestContext,
  who: string,
  method: "get" | "post" | "put",
  path: string,
  data?: unknown,
) => {
  const reply = await request[method](`/api${path}`, {
    headers: { Authorization: `Bearer dev:${who}` },
    data,
  });
  expect(reply.ok(), `${who} ${method} ${path}: ${await reply.text()}`).toBe(
    true,
  );
  return reply.status() === 204 ? null : reply.json();
};

/** Opens a page that needs a sign-in, and signs in on it. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  // Kept on the device by now, for the pages after this one.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("wingfoil:signed-in")))
    .not.toBeNull();
}
const bell = (page: Page) => page.locator("[data-bell]:visible");
const rows = (page: Page) =>
  page.getByRole("main").locator("[data-notification]");

const addEvent = (
  request: APIRequestContext,
  who: string,
  spotId: string,
  title: string,
) =>
  call(request, who, "post", "/events", {
    kind: "session",
    title,
    spotId,
    day: new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10),
    from: "18:00",
    to: "20:00",
    by: null,
    details: "",
    photoKey: null,
  });

test("a reply is pressed for under a comment, and is under the other's bell", async ({
  request,
  as,
}) => {
  await call(request, "pia", "post", "/comments/spots/rossnowlagh", {
    body: "Is the slipway clear?",
  });
  const rory = await as("rory");
  await rory.goto("/spot/rossnowlagh#comments");
  const comments = rory.getByRole("region", { name: "Comments" });
  const signIn = comments.getByRole("button", { name: "Sign in to comment" });
  const box = comments.getByRole("textbox", { name: "Your comment" });
  await expect(signIn.or(box)).toBeVisible(SLOW);
  if (await signIn.isVisible()) await signIn.click();
  await comments.getByRole("button", { name: "Reply to pia" }).click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("@pia ");
  // Pressed again, it does not name them twice.
  await comments.getByRole("button", { name: "Reply to pia" }).click();
  await expect(box).toHaveValue("@pia ");
  await rory.keyboard.type("since this morning");
  await comments.getByRole("button", { name: "Post comment" }).click();
  const skip = rory.getByRole("dialog").getByRole("button", { name: /skip/i });
  await expect(
    skip.or(comments.getByText("since this morning")).first(),
  ).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(comments.locator("[data-comment]")).toHaveCount(2);

  const pia = await as("pia");
  await open(pia, "/notifications");
  await expect(rows(pia)).toHaveCount(1);
  await expect(rows(pia)).toContainText("rory replied to you at Rossnowlagh");
  await expect(rows(pia)).toContainText("since this morning");
  await expect(bell(pia)).toHaveAccessibleName("Notifications, 1 new");
  // Under the bell on a wide screen, over whatever page it is.
  await pia.goto("/spot/keel");
  // Pressed before the sign-in is in, the bell is a link to their page.
  await expect(bell(pia)).toHaveAccessibleName("Notifications, 1 new", SLOW);
  await bell(pia).click(SLOW);
  const latest = pia.getByRole("dialog", { name: "Notifications" });
  await latest.getByRole("link", { name: /replied to you/ }).click(SLOW);
  await expect(pia).toHaveURL(/\/spot\/rossnowlagh#comments$/);
  await expect(bell(pia)).toHaveAccessibleName("Notifications", SLOW);
});

test("a spot is made a favourite, and an event there is told of", async ({
  request,
  as,
}) => {
  const sol = await as("sol");
  await open(sol, "/notifications");
  await expect(sol.getByText("Nothing yet")).toBeVisible(SLOW);
  await sol.goto("/spot/strandhill");
  const kept = sol.waitForResponse(
    (reply) =>
      reply.url().endsWith("/api/favourites") &&
      reply.request().method() === "PUT",
    SLOW,
  );
  await sol.getByRole("button", { name: "Save Strandhill" }).click(SLOW);
  await kept;
  const title = unique("Downwinder");
  await addEvent(request, "tess", "strandhill", title);
  // And one at a spot that is not.
  await addEvent(request, "tess", "keel", unique("Elsewhere"));
  await sol.goto("/notifications");
  await expect(rows(sol)).toHaveCount(1, SLOW);
  await expect(rows(sol)).toContainText("New event at Strandhill");
  await expect(rows(sol)).toContainText(title);
  // Nobody is named for it.
  await expect(rows(sol)).not.toContainText("tess");
  await sol.getByRole("button", { name: "Mark all read" }).click();
  await expect(bell(sol)).toHaveAccessibleName("Notifications");
  await expect(rows(sol)).toHaveCount(1);
});

test("what is told of is chosen in Settings, and kept", async ({ as }) => {
  const una = await as("una");
  await open(una, "/notifications");
  await una
    .getByRole("main")
    .getByRole("link", { name: "Notification settings" })
    .click(SLOW);
  await expect(una).toHaveURL(/\/settings#notifications$/);
  const events = una.getByRole("switch", {
    name: "Events at your favourite spots",
  });
  await expect(events).toHaveAttribute("aria-checked", "true", SLOW);
  const saved = una.waitForResponse("**/api/notifications/settings");
  await events.click();
  await saved;
  await una.reload();
  await expect(events).toHaveAttribute("aria-checked", "false", SLOW);
});

test("a computer is told with the site shut, once that is turned on", async ({
  request,
  as,
}) => {
  const vera = await as("vera");
  // No push service is reached from a test: the browser's part is stood in for.
  await vera.addInitScript((endpoint) => {
    let on = localStorage.getItem("e2e:push") !== null;
    const subscription = {
      endpoint,
      toJSON: () => ({
        endpoint,
        keys: {
          p256dh:
            "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
          auth: "BTBZMqHH6r4Tts7J_aSIgg",
        },
      }),
      unsubscribe: async () => {
        on = false;
        localStorage.removeItem("e2e:push");
        return true;
      },
    };
    Object.defineProperty(Notification, "permission", {
      get: () => localStorage.getItem("e2e:said") ?? "default",
    });
    Notification.requestPermission = async () => {
      localStorage.setItem("e2e:said", "granted");
      return "granted";
    };
    PushManager.prototype.getSubscription = async () =>
      (on ? subscription : null) as PushSubscription | null;
    PushManager.prototype.subscribe = async () => {
      on = true;
      localStorage.setItem("e2e:push", "1");
      return subscription as unknown as PushSubscription;
    };
  }, ENDPOINT);
  await open(vera, "/settings#notifications");
  const push = vera.getByRole("switch", { name: "Notify this computer" });
  await expect(push).toHaveAttribute("aria-checked", "false", SLOW);
  const given = vera.waitForRequest("**/api/notifications/targets");
  await push.click();
  expect((await given).postDataJSON()).toMatchObject({ endpoint: ENDPOINT });
  await expect(push).toHaveAttribute("aria-checked", "true", SLOW);
  await vera.reload();
  await expect(push).toHaveAttribute("aria-checked", "true", SLOW);
  await push.click();
  await expect(push).toHaveAttribute("aria-checked", "false");
  // The address is gone from their account: nothing is opened from it.
  const reply = await request.post("/api/notifications/opened", {
    data: { endpoint: ENDPOINT, id: "anything" },
  });
  expect(reply.status()).toBe(404);
});
