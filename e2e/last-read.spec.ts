import { expect, test } from "./fixtures";

/**
 * Coming back, the finder opens on the forecast this browser read last
 * (force5/src/lastRead.ts), and asks whether there is a newer one behind it.
 */
test("coming back, the list is drawn before the newest forecast has answered", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-spot-card]").first();
  await expect(card).toBeVisible();
  // With its wind and its sky in, which are read after its name.
  await expect(card.locator('[data-card-reading="weather"]')).toBeVisible();
  await page.waitForLoadState("networkidle");
  const said = await card.innerText();
  // Ten minutes on, every pointer's answer is held back.
  await page.evaluate(() => {
    const key = "wingfoil.read.v1";
    const read = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const url in read) read[url] -= 10 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(read));
  });
  await page.addInitScript(() => {
    const ask = window.fetch;
    window.fetch = (input, init) =>
      init?.cache === "no-cache" && /weather\/[^/]+\.json$/.test(String(input))
        ? new Promise(() => {})
        : ask(input, init);
  });
  await page.reload();
  await expect(card).toBeVisible();
  await expect.poll(() => card.innerText()).toBe(said);
});
