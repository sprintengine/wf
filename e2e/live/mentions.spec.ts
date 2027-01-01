import { expect, irishDay, test, type Page } from "./fixtures";
import { ride } from "./rides";

/**
 * What a comment names with an @: each reader is told what they could open,
 * and once a thing is gone, taken back or its owner has left, nobody is told
 * what it was called.
 */
interface Said {
  body: string;
  mentions?: {
    kind: string;
    at: number;
    length: number;
    href: string | null;
  }[];
}
/** The names in a comment, and where each goes. */
const named = ({ body, mentions = [] }: Said) =>
  Object.fromEntries(
    mentions.map(({ kind, at, length, href }) => [
      kind,
      [body.slice(at, at + length), href],
    ]),
  );
const ON = "/comments/spots/keel";
const SLOW = { timeout: 30000 };

test("a comment links what it names, for as long as it is there to open", async ({
  crowd,
  world,
  as,
}) => {
  const [aoife, cian, niamh] = ["aoife", "cian", "niamh"].map((name) =>
    crowd.member(name),
  );
  await aoife.ask(200, "PUT", "/me", { displayName: "Aoife of Achill" });
  const event = await cian.ask(201, "POST", "/events", {
    kind: "cleanup",
    title: "Quokka beach clean",
    spotId: "dollymount",
    day: irishDay(1),
    from: "10:00",
    to: "12:00",
    by: null,
    details: "",
    photoKey: null,
  });
  const activity = await aoife.ask(201, "POST", "/sessions", ride(9, 21));
  const { handle } = await aoife.get("/me");
  await niamh.ask(201, "POST", ON, {
    body: `With <@riders:${handle}> at <@events:${event.id}>, by <@spots:dollymount>, after <@activities:${activity.id}>.`,
  });

  /** As one reader, or nobody, is told it. */
  const told = async (who: typeof aoife | null): Promise<Said> =>
    (await (who ? who.get(ON) : crowd.read(ON))).comments.at(-1);

  const page = `/riders/${handle}?activity=${activity.id}`;
  const asMember = named(await told(cian));
  expect(asMember).toMatchObject({
    riders: ["Aoife of Achill", `/riders/${handle}`],
    events: ["Quokka beach clean", `/event/${event.id}`],
    spots: [expect.stringContaining("Dollymount"), "/spot/dollymount"],
    activities: [expect.stringContaining("Dollymount"), page],
  });
  // Signed out, there is an activity, and nothing of whose or where.
  expect(named(await told(null)).activities).toEqual([
    "an activity for members",
    page,
  ]);
  // How it is stored is nobody's to read, and nor is an account's id.
  for (const who of [null, cian, aoife])
    expect(JSON.stringify(await told(who))).not.toMatch(/<@|dev_/);

  const reader: Page = await as("cian");
  const comment = (text: string) =>
    reader
      .getByRole("region", { name: "Comments" })
      .getByRole("listitem")
      .filter({ hasText: text });
  await test.step("in a browser, the link opens the event", async () => {
    await reader.goto("/spot/keel#comments");
    await comment("With")
      .getByRole("link", { name: "Quokka beach clean" })
      .click(SLOW);
    await expect(reader).toHaveURL(new RegExp(`/event/${event.id}$`));
    await expect(reader.locator("[data-event-page]")).toContainText(
      "Quokka beach clean",
      SLOW,
    );
  });

  await test.step("an event that is taken down has no name", async () => {
    await cian.ask(204, "DELETE", `/events/${event.id}`);
    for (const who of [null, cian, niamh]) {
      const said = await told(who);
      expect(named(said).events).toEqual(["an event that’s gone", null]);
      expect(JSON.stringify(said)).not.toContain("Quokka");
    }
    // And nobody can name it any more.
    await cian.ask(400, "POST", ON, { body: `<@events:${event.id}>` });
  });

  await test.step("an activity its rider unpublishes is theirs alone", async () => {
    await aoife.ask(200, "PUT", `/sessions/${activity.id}`, {
      published: false,
    });
    const hidden = ["an activity you can’t open", null];
    expect(named(await told(cian)).activities).toEqual(hidden);
    expect(named(await told(null)).activities).toEqual(hidden);
    expect(named(await told(aoife)).activities[0]).toContain("Dollymount");
    await aoife.ask(204, "DELETE", `/sessions/${activity.id}`);
    expect(named(await told(aoife)).activities).toEqual(hidden);
  });

  await test.step("a rider who deletes their account is not named", async () => {
    await aoife.ask(204, "DELETE", "/me");
    await world.restart();
    for (const who of [null, cian]) {
      const said = await told(who);
      expect(named(said).riders[1]).toBeNull();
      expect(JSON.stringify(said)).not.toMatch(/achill|aoife/i);
    }
  });

  await reader.goto("/spot/keel#comments");
  await expect(comment("With")).toContainText("an event that’s gone", SLOW);
  await expect(comment("With").locator("a[data-mention]")).toHaveCount(1);
});
