import { AOIFE, CIAN } from "./people";
import { expect, message, sendReply, test, unique } from "./fixtures";

/**
 * S6. The phone project's one spec (playwright.config.ts): 390 wide, touch.
 * A phone opens on the latest threads, with the channels one tap away, and
 * each step down is a page of its own: the latest, a channel, a thread, a
 * reply.
 */
test("on a phone: the latest, a channel, a thread, a reply", async ({
  as,
  member,
}) => {
  const thread = await member(CIAN).startThread(
    "technique",
    unique("Gybing without coming off the foil"),
    "I touch down every time the wing goes over.",
  );

  const aoife = await as(AOIFE);
  await aoife.goto("/community");
  expect(aoife.viewportSize()?.width).toBe(390);

  const sideways = () =>
    aoife.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );

  // The latest threads are the page, and the thread just started is on it.
  await expect(
    aoife.getByRole("heading", { level: 1, name: "Latest" }),
  ).toBeVisible();
  await expect(
    aoife.getByRole("main").getByRole("link", { name: thread.title }),
  ).toBeVisible();
  const channels = aoife.getByRole("navigation", { name: "Channels" });
  await expect(channels).toBeHidden();
  expect(await sideways()).toBe(0);

  // The channels, one tap away.
  await aoife.getByRole("button", { name: "Channels" }).tap();
  await expect(channels.getByRole("link", { name: /Technique/ })).toBeVisible();
  expect(await sideways()).toBe(0);
  await channels.getByRole("link", { name: /Technique/ }).tap();

  // A channel: its threads, and the list it came from folds away again.
  await expect(aoife).toHaveURL(/\/community\/c\/technique$/);
  await expect(aoife.getByRole("heading", { level: 1 })).toHaveText(
    /Technique/,
  );
  await expect(channels).toBeHidden();
  // Technique has more tags than a phone is wide: the strip scrolls, the page does not.
  const strip = aoife
    .getByRole("navigation", { name: "Filter by tag" })
    .getByRole("list");
  expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  expect(await sideways()).toBe(0);
  await aoife.getByRole("main").getByRole("link", { name: thread.title }).tap();

  // A thread, and a reply from the docked composer.
  await expect(aoife).toHaveURL(new RegExp(`${thread.path}$`));
  await expect(aoife.getByRole("heading", { level: 1 })).toHaveText(
    thread.title,
  );
  await expect(message(aoife, "I touch down every time")).toBeVisible();
  await sendReply(aoife, "Look where you want to go, not at the wing.");
  await expect(message(aoife, "Look where you want to go")).toBeVisible();
  await expect(aoife.getByRole("textbox", { name: "Your reply" })).toHaveValue(
    "",
  );
  expect(await sideways()).toBe(0);

  // It is in the thread for everyone, not only on this page.
  await aoife.reload();
  await expect(message(aoife, "Look where you want to go")).toBeVisible();
});

test("on a phone: every face a reaction can be is on the screen", async ({
  as,
  member,
}) => {
  const thread = await member(CIAN).startThread(
    "technique",
    unique("Pumping onto the foil"),
    "How many pumps does it take you?",
  );
  const aoife = await as(AOIFE);
  await aoife.goto(thread.path);
  await aoife.getByRole("button", { name: "Add a reaction" }).first().tap();
  const faces = aoife.getByRole("group", { name: "Reactions" });
  await expect(faces.getByRole("button")).toHaveCount(12);
  for (const face of await faces.getByRole("button").all())
    await expect(face).toBeInViewport({ ratio: 1 });
  await faces.getByRole("button", { name: "👍" }).tap();
  await expect(
    aoife.getByRole("button", { name: "👍 1, take yours off" }),
  ).toBeVisible();

  // A reply's button stands further right, where neither edge leaves room.
  await sendReply(aoife, "Three, then a pause.");
  const reply = message(aoife, "Three, then a pause.");
  await reply.dispatchEvent("pointerdown", { pointerType: "touch" });
  await expect(
    reply.getByRole("toolbar", { name: "Message actions" }),
  ).toHaveCSS("opacity", "1");
  await reply.dispatchEvent("pointerup", { pointerType: "touch" });
  await reply.getByRole("button", { name: "Add a reaction" }).tap();
  for (const face of await faces.getByRole("button").all())
    await expect(face).toBeInViewport({ ratio: 1 });
});

test("signed in, the finder's bar fits the smallest phones", async ({ as }) => {
  const aoife = await as(AOIFE);
  // Signed in before, so the finder asks who she is (shared/web/riderSync.ts).
  await aoife.addInitScript(() =>
    localStorage.setItem("wingfoil:signed-in", "1"),
  );
  for (const width of [320, 360, 375]) {
    await aoife.setViewportSize({ width, height: 700 });
    await aoife.goto("/");
    await aoife.locator('[data-view-switch][data-view="list"]:visible').tap();
    const bar = aoife.locator(".app-bar [data-top-bar]");
    await expect(bar.locator("[data-bell]")).toBeVisible();
    // Each in turn, none under the next and the last whole on the screen.
    const ends = await bar.evaluate((el) =>
      [...el.querySelectorAll("a, button")]
        .filter((b) => b.checkVisibility())
        .map((b) => b.getBoundingClientRect())
        .filter((box) => box.width > 1)
        .sort((a, b) => a.left - b.left)
        .map((box) => [box.left, box.right]),
    );
    expect(ends.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < ends.length; i++)
      expect(ends[i][0]).toBeGreaterThanOrEqual(ends[i - 1][1]);
    expect(ends.at(-1)![1]).toBeLessThanOrEqual(width);
  }
});
