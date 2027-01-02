import { expect, test, unique } from "./fixtures";

/**
 * The community, the marketplace and the leaderboards are drawn again from what
 * they last said (shared/web/remembered.ts) while the API is asked.
 */
const held = /\/api\/(community|market|sessions)\//;

test("opened again, a section is drawn before the API has answered, and then brought up to date", async ({
  as,
  request,
}) => {
  const title = unique("Winter boots");
  const reply = await request.post("/api/community/channels/general/threads", {
    headers: { Authorization: "Bearer dev:mona" },
    data: { title, body: "Which do you wear?", tagId: null, photoKeys: [] },
  });
  expect(reply.ok(), await reply.text()).toBe(true);
  const nils = await as("nils");
  for (const path of ["/community", "/market", "/leaderboards"]) {
    await nils.goto(path);
    const main = nils.getByRole("main");
    await expect(main).toBeVisible();
    await expect(nils.locator("[aria-busy=true]")).toHaveCount(0);
    const said = (await main.innerText()).slice(0, 400);
    let release = () => {};
    const wait = new Promise<void>((done) => (release = done));
    await nils.route(held, async (route) => {
      await wait;
      await route.fallback();
    });
    await nils.reload();
    await expect
      .poll(async () => (await main.innerText()).slice(0, 400))
      .toBe(said);
    release();
    await nils.unrouteAll({ behavior: "wait" });
  }
});
