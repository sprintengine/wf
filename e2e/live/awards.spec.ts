import {
  duePeriods,
  isYear,
  lastPicked,
  periodName,
  periodWords,
} from "../../sessions/shared/awards";
import { STAFF } from "../community/people";
import { expect, irishDay, test } from "./fixtures";
import { ride } from "./rides";
import { AWARDS_FROM, SITE } from "./world";

/**
 * The months and years that are won: picked by the timer, shown to who has won
 * them, kept whatever is deleted after, and gone with their rider. Which day
 * they are picked on is in sessions/shared/awards.test.ts.
 */
const SLOW = { timeout: 30000 };

test("a month is won, shared with a link, and kept until its rider leaves", async ({
  crowd,
  world,
  as,
}) => {
  const today = irishDay();
  const month = lastPicked(today);
  const year = duePeriods(today, AWARDS_FROM).filter(isYear).at(-1)!;
  const daysSince = (day: string) =>
    (Date.parse(today) - Date.parse(day)) / (24 * 3600_000);
  const toMonth = daysSince(`${month}-15`);

  const [aoife, cian, niamh] = ["aoife", "cian", "niamh"].map((name) =>
    crowd.member(name),
  );
  await cian.ask(201, "POST", "/sessions", ride(30, 24));
  await world.daysPass(daysSince(`${year}-06-15`) - toMonth);
  const long = await aoife.ask(201, "POST", "/sessions", ride(12, 21));
  await aoife.ask(201, "POST", "/sessions", ride(2, 12));
  await cian.ask(201, "POST", "/sessions", ride(6, 26));
  // Further than any, and not published.
  await niamh.ask(201, "POST", "/sessions", ride(40, 27, { published: false }));
  const awards = async (who: typeof aoife) =>
    (await who.get("/sessions/mine")).awards;
  expect(await awards(aoife)).toEqual([]);

  await world.daysPass(toMonth);
  await world.quarterHour();
  await world.quarterHour();
  const won = await awards(aoife);
  expect(won).toEqual(
    [
      ["distance", 14],
      ["longest", 12],
      ["jibes", 14],
    ].map(([board, value]) => ({
      board,
      value,
      period: month,
      id: expect.any(String),
    })),
  );
  expect(await awards(niamh)).toEqual([]);
  const { periods } = await niamh.get("/sessions/awards");
  expect(
    periods.map(({ period, winners }: any) => [
      period,
      winners.map(({ board, name }: any) => `${board} ${name}`),
    ]),
  ).toEqual(
    expect.arrayContaining([
      [month, ["speed cian", "distance aoife", "longest aoife", "jibes aoife"]],
      [year, ["speed cian", "distance cian", "longest cian", "jibes cian"]],
    ]),
  );
  // Another member sees what was won, and no link that is not theirs to give.
  const { handle } = await aoife.get("/me");
  const seen = (await niamh.get(`/sessions/riders/${handle}`)).awards;
  expect(seen).toHaveLength(3);
  for (const award of seen) expect(award).not.toHaveProperty("id");
  await crowd.read("/sessions/awards", 401);

  const phone = await as("aoife", true);
  const news = phone.getByRole("dialog", { name: "You won an award" });
  const words = ["Furthest in total", "Furthest in one activity", "Most jibes"];
  await test.step("the badges come up, on whatever page, until they are closed", async () => {
    await phone.goto("/dashboard");
    await phone
      .getByRole("main")
      .getByRole("button", { name: "Sign in" })
      .click(SLOW);
    await expect(news).toBeVisible(SLOW);
    await phone.goto("/spot/dollymount");
    for (const [i, what] of words.entries()) {
      await expect(news).toContainText(`${i + 1} / 3`, SLOW);
      await expect(news).toContainText(what);
      await expect(news).toContainText(periodWords(month));
      if (!i) {
        await news.getByRole("button", { name: /^Share/ }).click();
        const picture = phone.locator("[data-share-picture]");
        await expect
          .poll(
            () => picture.evaluate((el: HTMLImageElement) => el.naturalWidth),
            SLOW,
          )
          .toBe(1200);
        await phone.keyboard.press("Escape");
        await expect(picture).toHaveCount(0);
      }
      await news
        .getByRole("button")
        .filter({ hasText: "Close" })
        .click({ timeout: 10000 });
    }
    await expect(news).toHaveCount(0);
    await expect
      .poll(async () => (await aoife.get("/sessions/awards/fresh")).awards)
      .toEqual([]);
  });

  await test.step("they stay on the rider's own page, and open again", async () => {
    await phone.goto("/dashboard");
    const shelf = phone.getByRole("region", { name: "Awards" });
    await expect(shelf.getByRole("listitem")).toHaveCount(3, SLOW);
    await expect(news).toHaveCount(0);
    await shelf.getByRole("button", { name: /^Most jibes/ }).click();
    await expect(
      phone.getByRole("dialog", { name: "Your award" }),
    ).toContainText("14");
  });

  await test.step("the winners are on the leaderboards", async () => {
    const reader = await as("niamh");
    await reader.goto("/leaderboards");
    await reader
      .getByRole("main")
      .getByRole("button", { name: "Sign in" })
      .click(SLOW);
    const winners = reader.getByRole("region", {
      name: `${periodName(month)}’s winners`,
    });
    await expect(winners.getByRole("listitem")).toHaveCount(4, SLOW);
    await winners.getByRole("link", { name: "aoife" }).first().click();
    const shelf = reader.getByRole("region", { name: "Awards" });
    await expect(shelf.getByRole("listitem")).toHaveCount(3, SLOW);
    await expect(shelf.getByRole("button")).toHaveCount(0);
  });

  const link = `/award/${won[0].id}`;
  const visitor = await as(null);
  const site = (path: string) => world.fetch(`${SITE}${path}`);
  const gone = async () => {
    expect((await site(`/share${link}.png`)).status).toBe(404);
    expect(await (await site(link)).text()).not.toContain("aoife");
    await crowd.read(`/sessions/awards/${won[0].id}`, 404);
  };
  await test.step("anyone with the link sees the one award", async () => {
    const told = await (await site(link)).text();
    expect(told).toContain("aoife");
    expect(told).toContain(`/share${link}.png`);
    expect((await site(`/share${link}.png`)).status).toBe(200);
    await visitor.goto(link);
    const page = visitor.locator("[data-award-page]");
    await expect(page).toContainText("Furthest in total", SLOW);
    await expect(page).toContainText("aoife");
    await expect(
      page.getByRole("link", { name: "Leaderboards" }),
    ).toBeVisible();
  });

  await test.step("it stays when its activity is deleted, and after a restart", async () => {
    await aoife.ask(204, "DELETE", `/sessions/${long.id}`);
    await world.quarterHour();
    await world.restart();
    expect(await awards(aoife)).toEqual(won);
    expect((await crowd.read(`/sessions/awards/${won[0].id}`)).value).toBe(14);
  });

  await test.step("it goes when the team deletes an activity of theirs", async () => {
    const staff = crowd.member(STAFF);
    await staff.get("/me");
    const [{ id }] = (await cian.get("/sessions/mine")).sessions;
    await staff.ask(204, "DELETE", `/sessions/${id}`);
    expect(
      (await awards(cian)).filter((award: any) => award.period === month),
    ).toEqual([]);
  });

  await test.step("and it goes with its rider", async () => {
    await aoife.ask(204, "DELETE", "/me");
    await gone();
    await visitor.reload();
    await expect(visitor.locator("[data-award-page]")).toHaveCount(0, SLOW);
    await expect(visitor.getByText("aoife")).toHaveCount(0);
  });
});
