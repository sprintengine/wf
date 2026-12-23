import { expect, chosenPlace, stripRow, test } from "./fixtures";

test("public riding places are on the chart and the Blast alias finds Kilcrea, with its sources behind the i", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 844 });
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  // Riding places only: no schools, clubs or areas among the lights.
  for (const kind of ["operator", "club", "area"])
    await expect(page.locator(`.spot-marker[data-kind="${kind}"]`)).toHaveCount(
      0,
    );
  // On the full chart the search is a round button that opens the field.
  const opener = page.locator("[data-spot-search-open]");
  if (await opener.isVisible()) await opener.click();
  const search = page.getByRole("combobox", { name: "Search spots" });
  for (const alias of ["Blast", "Kilcrea", "Donabate"]) {
    await search.fill(alias);
    // Donabate is also a beach of its own on the far side of the peninsula,
    // and the owner's Donabate North Beach beyond it, so that alias finds all
    // three; the estuary is still the one Blast names.
    const rows = page
      .locator("[data-spot-option]")
      .filter({ hasText: "Kilcrea — Malahide Estuary" });
    await expect(rows).toHaveCount(1);
    await expect(page.locator("[data-spot-option]")).toHaveCount(
      alias === "Donabate" ? 3 : 1,
    );
  }
  await search.fill("Kilcrea");
  await page.locator("[data-spot-option]").click();
  const blast = page.locator('[data-spot-id="kilcrea"]');
  await expect(blast).toHaveClass(/\bsel\b/);
  // The scrub bar names it, and its wind is read out in the row under the hours.
  await expect(chosenPlace(page)).toContainText("Kilcrea — Malahide Estuary");
  await expect(stripRow(page, "wind").locator(".st-cell").first()).toHaveText(
    /^\d+$/,
    { timeout: 30000 },
  );
  // The chart's own sources, the licences with them.
  await page.getByRole("button", { name: "Where our data comes from" }).click();
  await expect(
    page.getByRole("dialog", { name: "Where our data comes from" }),
  ).toContainText("CC BY 4.0");
  await page.keyboard.press("Escape");
  if (await opener.isVisible()) await opener.click();
  await search.fill("Newtownards");
  await page.locator("[data-spot-option]").click();
  await expect(page.locator('[data-spot-id="newtownards"]')).toHaveClass(
    /\bsel\b/,
  );
  await expect(chosenPlace(page)).toContainText(/Newtownards/);
});
