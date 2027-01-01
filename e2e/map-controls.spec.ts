import {
  chartTime,
  closeLayers,
  expect,
  FIELD_KEY,
  fieldChoice,
  layersButton,
  layersSheet,
  layerTile,
  openChart,
  openFromMenu,
  openLayers,
  openMenu,
  setLayer,
  SITE_ROW_TEXTS,
  SITE_ROWS,
  siteNav,
  siteRow,
  test,
  helpPart,
  openPart,
  partList,
} from "./fixtures";

test("the chart's controls: Layers and the menu at the top right, the menu by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 844 });
  await openChart(page);
  const tools = page.locator("[data-chart-tools]");
  // No zoom buttons and no "all of Ireland" over the chart: a finger
  // pinches, a wheel turns, the keys zoom the focused map.
  for (const name of ["Show all of Ireland", "Zoom in", "Zoom out"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  // Two round buttons: Layers and the menu. What riders put on the map is
  // the finder's alone.
  await expect(tools.getByRole("button")).toHaveCount(2);
  for (const name of ["Layers", "Site menu"])
    await expect(
      tools.getByRole("button", { name, exact: true }),
    ).toBeVisible();
  // Clear of the time, with no top bar over them.
  await expect(page.locator("[data-top-bar]")).toBeHidden();
  const box = (await layersButton(page).boundingBox())!;
  const bar = (await chartTime(page).boundingBox())!;
  expect(box.y + box.height).toBeLessThan(bar.y);
  expect(box.y).toBeLessThan(30);
  // The menu is the site's navigation, in its groups, by keyboard, and no
  // layers in it: they are the Layers sheet.
  const menu = tools.getByRole("button", { name: "Site menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(siteRow(page, "Spot finder")).toBeFocused();
  await expect(siteNav(page).getByRole("link")).toHaveText(SITE_ROW_TEXTS);
  await expect(
    page.getByRole("dialog", { name: "Site menu" }).getByText("Layers"),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  // Layers opens its sheet: the map's colours across its head, then a row
  // for each thing else, its control at its right.
  await expect(layersSheet(page)).toHaveCount(0);
  await layersButton(page).click();
  await expect(layersButton(page)).toHaveAttribute("aria-expanded", "true");
  const sheet = layersSheet(page);
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("group", { name: "Colour the sea by", exact: true }),
  ).toBeVisible();
  await expect(sheet.locator("[data-layers-row]")).toHaveText([
    /^Measured wind/,
    /^Currents/,
    /^Depths/,
    "Moving wind lines",
    /^Satellite photo/,
    /^Wind model/,
    "Zoom",
  ]);
  // What colours the map is the field, chosen above the layers, not a layer.
  for (const name of ["Coloured wind", "Tidal depth", "Rain"])
    await expect(layerTile(page, name)).toHaveCount(0);
  // The depths are one switch, off until a rider asks.
  await expect(layerTile(page, "Depths")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  // The wind's particles, on at first, and the wind measured at the
  // stations, off on the full chart.
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(layerTile(page, "Measured wind")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  // Wind colours the map, the particles staying on over it.
  await fieldChoice(page, "Wind").click();
  await expect(fieldChoice(page, "Wind")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await closeLayers(page);
  // A layer switched on stays on.
  await setLayer(page, "Currents", true);
  await page.reload();
  await openLayers(page);
  await expect(layerTile(page, "Currents")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await closeLayers(page);
  await setLayer(page, "Currents", false);
  // The key is in Help, rather than on the chart.
  await openFromMenu(page, "Help");
  await helpPart(page, "The map’s key");
  await expect(openPart(page)).toContainText(
    "how deep the water is when the tide is at its lowest",
  );
  await page.keyboard.press("Escape");
  await expect(openPart(page)).toHaveCount(0);
  // The credits, linked, at the foot of Layers.
  await openLayers(page);
  const print = layersSheet(page).locator('[data-disclosure="sources"]');
  await print.locator("summary, button").first().click();
  await expect(
    print.locator('a[href="https://www.openstreetmap.org/copyright"]'),
  ).toBeVisible();
  await expect(
    print.locator('a[href="https://openfreemap.org/"]'),
  ).toBeVisible();
  await expect(print).toContainText("EMODnet");
  await expect(print).toContainText("Do not use this map for navigation");
});

test("what the map means is in Help, over the chart, a part at a time, with its list beside it", async ({
  page,
}) => {
  // The tidal depth on: the Tide field, as a rider who left it so.
  await page.addInitScript(
    (key) => localStorage.setItem(key, "tide"),
    FIELD_KEY,
  );
  await openChart(page);
  // Its key is not drawn on the chart.
  await expect(page.locator(".foil-key")).toHaveCount(0);
  await openFromMenu(page, "Help");
  await expect(page).toHaveURL(/\/help$/);
  await expect(page).toHaveTitle(/^Help/);
  const list = partList(page, "Help");
  await expect(list.locator("[data-row] > span:nth-child(2)")).toHaveText([
    "The map’s key",
    "Stars",
    "Wind & gusts",
    "Forecast models",
    "Water depth",
    "Currents",
    "Waves",
    "Weather",
    "Satellite",
    "Sources & credits",
    "Our model, explained",
    "Use with AI",
    "Take the tour",
    "Help and support",
    "About us",
  ]);
  const row = (name: string) => list.getByRole("link", { name, exact: true });
  const info = openPart(page);
  await expect(row("The map’s key")).toHaveAttribute("aria-current", "page");
  await expect(info.getByRole("heading", { name: /^The spots/ })).toBeVisible();
  await helpPart(page, "Water depth");
  await expect(row("Water depth")).toHaveAttribute("aria-current", "page");
  await expect(row("The map’s key")).not.toHaveAttribute("aria-current", /./);
  await expect(info).toContainText("Deep enough, 1 m or more");
  await helpPart(page, "Sources & credits");
  await expect(info).toContainText("Do not use this map for navigation");
  // Every wave model's licence credit, Copernicus Marine's in its own words.
  await expect(info).toContainText(
    "Generated using E.U. Copernicus Marine Service Information; https://doi.org/10.48670/moi-00025",
  );
  // The stars are explained in it, with the way on to the page that works
  // them through, and to the setting that moves them.
  await helpPart(page, "Stars");
  await expect(
    info.getByRole("link", { name: "Our model, explained" }),
  ).toHaveAttribute("href", "/stars");
  // Each part is an address, and Back is the part before.
  await expect(page).toHaveURL(/\/help#stars$/);
  await page.goBack();
  await expect(
    info.getByRole("heading", { level: 1, name: "Sources & credits" }),
  ).toBeVisible();
  // Escape is the way back to the chart.
  await page.keyboard.press("Escape");
  await expect(info).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?map$/);
});

for (const width of [800, 1440]) {
  test(`the menu is the forecast, what riders share, then the account and Help, in named groups, at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openChart(page);
    const menu = page.getByRole("button", { name: "Site menu" });
    await openMenu(page);
    const finder = siteRow(page, "Spot finder");
    const at = async (name: string) =>
      (await siteRow(page, name).boundingBox())!;
    const rows = await Promise.all(SITE_ROWS.map(at));
    // In one column, down the menu in order, with a wider gap between the
    // groups than between the rows of one.
    for (const [i, box] of rows.entries()) {
      expect(box.x).toBe(rows[0].x);
      if (i) expect(box.y).toBeGreaterThan(rows[i - 1].y);
    }
    const step = (i: number) => rows[i].y - rows[i - 1].y;
    // The first of each group: Community and Your account.
    for (const name of ["Community", "Your account"])
      expect(step(SITE_ROWS.indexOf(name))).toBeGreaterThan(step(1) + 10);
    await finder.click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/\/$/);
    // Under 1100 px the finder opens on its map, the list a switch away.
    await expect(
      width < 1100
        ? page.locator('[data-narrow-foot="map"]')
        : page.locator("[data-spot-finder]"),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}
