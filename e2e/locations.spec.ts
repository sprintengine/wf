import { expect, test } from "./fixtures";

test("public riding places are on the finder's map, and the Blast alias finds Kilcrea", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  // Riding places only: no schools, clubs or areas among the lights.
  for (const kind of ["operator", "club", "area"])
    await expect(page.locator(`.spot-marker[data-kind="${kind}"]`)).toHaveCount(
      0,
    );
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
});
