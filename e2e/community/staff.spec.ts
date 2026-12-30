import { AOIFE, STAFF } from "./people";
import { expect, message, sendReply, test, unique } from "./fixtures";

/** Of this file alone: a suspension outlives a test, as the API does. */
const TROUBLE = "fergal";

test("staff suspend a member from their profile, and lift it again", async ({
  as,
  member,
}) => {
  await member(STAFF).arrive();
  const thread = await member(AOIFE).startThread(
    "general",
    unique("Anyone out on Sunday?"),
    "Light in the morning, building after lunch.",
  );
  await member(TROUBLE).reply(thread, "First.");

  const aoife = await as(AOIFE);
  await aoife.goto(`/community/u/${TROUBLE}`);
  await expect(
    aoife.getByRole("heading", { name: TROUBLE, level: 1 }),
  ).toBeVisible();
  await expect(aoife.getByRole("button", { name: "Suspend…" })).toHaveCount(0);

  const staff = await as(STAFF);
  await staff.goto(`/community/u/${TROUBLE}`);
  await staff.getByRole("button", { name: "Suspend…" }).click();
  const dialog = staff.getByRole("dialog", { name: `Suspend ${TROUBLE}` });
  await dialog.getByLabel("For how long?").selectOption("A day");
  await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(staff.getByText(/^Suspended until/)).toBeVisible();

  const trouble = await as(TROUBLE);
  await trouble.goto(thread.path);
  await sendReply(trouble, "Let me back in.");
  await expect(
    trouble.getByText(/Your account is suspended until/),
  ).toBeVisible();

  await staff.reload();
  await staff.getByRole("button", { name: "Lift suspension" }).click();
  await expect(staff.getByRole("button", { name: "Suspend…" })).toBeVisible();
  await trouble.reload();
  await sendReply(trouble, "Sorry about that.");
  await expect(message(trouble, "Sorry about that.")).toBeVisible();
});

test("the house rules open from the rail and from a new thread", async ({
  as,
}) => {
  const page = await as(AOIFE);
  await page.goto("/community");
  await page
    .getByRole("navigation", { name: "Channels" })
    .getByRole("link", { name: "House rules" })
    .click();
  await expect(page).toHaveURL(/\/community\/rules$/);
  await expect(
    page.getByRole("heading", { name: "House rules", level: 1 }),
  ).toBeVisible();
  await page.goto("/community?new=1");
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "House rules" }),
  ).toHaveAttribute("href", "/community/rules");
});

test("a member deletes their account, and what they wrote stays under no name", async ({
  as,
  member,
}) => {
  const leaver = "muireann";
  const thread = await member(leaver).startThread(
    "general",
    unique("Lost my leash"),
    "Somewhere near the slip.",
  );
  const page = await as(leaver);
  await page.goto(`/community/u/${leaver}`);
  await page.getByRole("button", { name: "Delete account…" }).click();
  await page
    .getByRole("dialog", { name: "Delete your account?" })
    .getByRole("button", { name: "Delete account" })
    .click();
  await expect(page).toHaveURL(/\/$/);

  const reader = await as(AOIFE);
  await reader.goto(thread.path);
  const words = message(reader, "Somewhere near the slip.");
  await expect(words).toContainText("Former member");
  await expect(words).not.toContainText(leaver);
  await reader.goto(`/community/u/${leaver}`);
  await expect(reader.getByText("That member does not exist")).toBeVisible();
});
